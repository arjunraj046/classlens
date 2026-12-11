import fs from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { GoogleGenAI, FileState, createPartFromBase64, createPartFromUri, createUserContent } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  CALIBRATION_NOTES,
  CLASS_CONTEXT,
  CRITERIA,
  CRITERION_SCALE,
  GATES,
  REFERENCE_PROFILES,
  SCALE_GUIDE,
} from '../config/rubric.js';

// Talks to Gemini. The model never decides the final label; scoringService does that.
//
//   analyseAudio(audioPath, { mimeType, part, parts, startSeconds, durationSeconds, signal })
//     Rates one part of the class (audio) against every criterion and gate.
//     Timestamps in the result are relative to the start of that audio file.
//     result.model is the model that answered (the fallback model if the main one was busy).
//   rateWholeClass(partsSummary, triggeredGates, { signal })
//     Text-only: rates every criterion for the whole class from the per-part findings
//     (so a warm-up or game phase doesn't drag down teaching scores), and writes the
//     summary, strengths and improvements. The label is still calculated in code.
//
// Privacy: never log prompts, responses or transcripts. Audio parts (about 3.5 MB per
// 15 minutes) are sent inline with the request, so nothing is stored at Google. Larger
// audio goes through the Files API and is deleted straight after the request.
// Busy / overloaded errors are retried briefly; if they persist, err.status = 429.

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
const MAX_FILE_WAIT_MS = 2 * 60 * 1000;
// Requests are limited to 20 MB; base64 adds a third, so send up to 14 MB inline.
const MAX_INLINE_BYTES = 14 * 1024 * 1024;

function clock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${String(m).padStart(2, '0')}:${sec}`;
}

// ---------- Part analysis (audio) ----------

function rubricText() {
  return {
    criteria: CRITERIA.map((c) => `- ${c.key} (${c.label}): ${c.description}`).join('\n'),
    scale: Object.entries(SCALE_GUIDE)
      .map(([score, text]) => `  ${score} = ${text}`)
      .join('\n'),
    notes: CALIBRATION_NOTES.map((n) => `- ${n}`).join('\n'),
    profiles: Object.entries(REFERENCE_PROFILES)
      .map(([label, text]) => `- ${label}: ${text}`)
      .join('\n'),
  };
}

function buildPartPrompt({ part, parts, startSeconds, durationSeconds }) {
  const { criteria, scale, notes, profiles } = rubricText();
  const gates = GATES.filter((g) => !g.firstPartOnly || part === 1)
    .map((g) => `- ${g.key} (${g.label}): ${g.description}`)
    .join('\n');
  const context =
    parts > 1
      ? `This audio is part ${part} of ${parts} of one class, covering ${clock(startSeconds)} to ` +
        `${clock(startSeconds + durationSeconds)} of the full recording. Judge only this part; the whole ` +
        'class is rated afterwards from all parts. Classes move through phases (warm-up, teaching, practice, ' +
        'games). If this part has no teaching segment, set concept_teaching to not observed instead of scoring ' +
        'it low, and judge structure only by whether this phase is purposeful.'
      : 'This audio is the whole class.';

  return `You are an experienced, fair reviewer of online classes for children. Listen to this
recording and assess the quality of teaching using ONLY what you can hear.

${CLASS_CONTEXT}

${context}

Listen to the WHOLE audio, from the first minute to the last, before rating. Problems in
the middle or at the end matter as much as the opening.

Rate each criterion from ${CRITERION_SCALE.min} to ${CRITERION_SCALE.max}:
${scale}

What classes at each rating looked like in reviewer-labelled examples:
${profiles}

Compare what you hear with these examples. Give a high score only with clear evidence, and do
not lower a score for things the reviewers consider normal:
${notes}

Criteria:
${criteria}

For every criterion:
- If the audio does not give enough evidence to judge it fairly, set "observed" to false and "score" to null.
- Otherwise set "observed" to true and give an integer score.
- Give a one or two sentence rationale.
- Give 2 or 3 pieces of evidence, spread across the beginning, middle and end of this audio
  where possible, each with the timestamp (mm:ss from the start of THIS audio) and a short
  observation in your own words.
- If the score is below ${CRITERION_SCALE.max}, at least one piece of evidence must show what held it back.

Report whether each of these serious problems happened in this audio, with a timestamp and
short observation if it did. Only report a problem you clearly hear:
${gates}

Then write a 2 to 3 sentence summary, 2 to 4 strengths and 2 to 4 concrete improvements for this audio.

Rules:
- Paraphrase. Never quote speech word for word and never include children's names or any
  personal details.
- Be fair and specific; do not reward or penalise things you cannot hear.
- Respond with JSON only, matching the schema.`;
}

const evidenceJsonSchema = {
  type: 'object',
  properties: { timestamp: { type: 'string' }, observation: { type: 'string' } },
  required: ['timestamp', 'observation'],
};

const PART_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', enum: CRITERIA.map((c) => c.key) },
          observed: { type: 'boolean' },
          score: { type: ['integer', 'null'], minimum: CRITERION_SCALE.min, maximum: CRITERION_SCALE.max },
          rationale: { type: 'string' },
          evidence: { type: 'array', items: evidenceJsonSchema },
        },
        required: ['key', 'observed', 'score', 'rationale', 'evidence'],
      },
    },
    gates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', enum: GATES.map((g) => g.key) },
          triggered: { type: 'boolean' },
          evidence: { type: 'array', items: evidenceJsonSchema },
        },
        required: ['key', 'triggered'],
      },
    },
    summary: { type: 'string' },
    strengths: { type: 'array', items: { type: 'string' } },
    improvements: { type: 'array', items: { type: 'string' } },
  },
  required: ['criteria', 'gates', 'summary', 'strengths', 'improvements'],
};

const evidence = z.object({ timestamp: z.string().default(''), observation: z.string() });
const partSchema = z.object({
  criteria: z.array(
    z.object({
      key: z.string(),
      observed: z.boolean(),
      score: z.number().int().min(CRITERION_SCALE.min).max(CRITERION_SCALE.max).nullable(),
      rationale: z.string().default(''),
      evidence: z.array(evidence).default([]),
    }),
  ),
  gates: z
    .array(z.object({ key: z.string(), triggered: z.boolean(), evidence: z.array(evidence).default([]) }))
    .default([]),
  summary: z.string().default(''),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
});

// ---------- Whole-class rating (text only) ----------

const CLASS_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', enum: CRITERIA.map((c) => c.key) },
          observed: { type: 'boolean' },
          score: { type: ['integer', 'null'], minimum: CRITERION_SCALE.min, maximum: CRITERION_SCALE.max },
          rationale: { type: 'string' },
        },
        required: ['key', 'observed', 'score', 'rationale'],
      },
    },
    summary: { type: 'string' },
    strengths: { type: 'array', items: { type: 'string' } },
    improvements: { type: 'array', items: { type: 'string' } },
  },
  required: ['criteria', 'summary', 'strengths', 'improvements'],
};

const classSchema = z.object({
  criteria: z
    .array(
      z.object({
        key: z.string(),
        observed: z.boolean(),
        score: z.number().int().min(CRITERION_SCALE.min).max(CRITERION_SCALE.max).nullable(),
        rationale: z.string().default(''),
      }),
    )
    .default([]),
  summary: z.string(),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
});

function buildClassPrompt(partsSummary, triggeredGates) {
  const { criteria, scale, notes, profiles } = rubricText();
  return `You are an experienced, fair reviewer of online classes for children. A class was
reviewed in ${partsSummary.length} consecutive parts by listening to its audio. Using the findings
from every part, rate the WHOLE class.

${CLASS_CONTEXT}

A good class moves through phases, so judge the class as a whole: teaching only needs to happen
in one part, a warm-up or a quiet game phase is normal, and structure means the flow across all parts.
Part scores were given without seeing the rest of the class; use them as evidence, not as an average.

Rate each criterion from ${CRITERION_SCALE.min} to ${CRITERION_SCALE.max}:
${scale}

What classes at each rating looked like in reviewer-labelled examples:
${profiles}

What these reviewers consider normal or important:
${notes}

Criteria:
${criteria}

Serious problems found (they limit the final rating separately in code; do not lower
criterion scores again just because of them):
${JSON.stringify(triggeredGates)}

Findings per part:
${JSON.stringify(partsSummary)}

Write:
- for each criterion: "observed", an integer score (null if not observed) and a one or two sentence
  rationale mentioning where in the class things went well or badly,
- a 2 to 4 sentence overall summary that reflects the whole class, including how it changed over time,
- 2 to 4 strengths and 2 to 4 concrete improvements for the class as a whole.

Paraphrase only; no quotes, no children's names. Respond with JSON only.`;
}

// ---------- Shared helpers ----------

/** Gives rate-limit and overload errors status 429 so the user sees "AI service is busy". */
function normaliseError(err) {
  if (err?.status === 429 || err?.status === 503) {
    const busy = new Error(`Gemini is busy (${err.status}): ${err.message}`);
    busy.name = 'GeminiBusyError';
    busy.status = 429;
    return busy;
  }
  return err;
}

// Temporary errors (overload 5xx, per-minute rate limit 429) are retried. "High demand"
// errors are specific to one model, so the later tries use GEMINI_FALLBACK_MODEL if set.
const ATTEMPTS = [
  { waitMs: 0, fallback: false },
  { waitMs: 5000, fallback: false },
  { waitMs: 15000, fallback: true },
  { waitMs: 30000, fallback: true },
];

/** Returns { data, model }: the validated JSON and the model that produced it. */
async function generateJson(contents, responseJsonSchema, zodSchema, signal) {
  const config = {
    temperature: 0,
    responseMimeType: 'application/json',
    responseJsonSchema,
    maxOutputTokens: 8192,
    abortSignal: signal,
  };

  let response;
  let model;
  for (const [index, attempt] of ATTEMPTS.entries()) {
    if (attempt.waitMs) await sleep(attempt.waitMs, null, { signal });
    model = (attempt.fallback && env.GEMINI_FALLBACK_MODEL) || env.GEMINI_MODEL;
    try {
      response = await ai.models.generateContent({ model, contents, config });
      break;
    } catch (err) {
      const temporary = (err?.status === 429 || err?.status >= 500) && !signal?.aborted;
      if (!temporary || index === ATTEMPTS.length - 1) throw err;
    }
  }

  const text = response.text;
  if (!text) {
    const reason = response.candidates?.[0]?.finishReason ?? 'no content';
    throw new Error(`Gemini returned an empty response (${reason})`);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Gemini returned invalid JSON');
  }
  const parsed = zodSchema.safeParse(json);
  if (!parsed.success) {
    // Report only which fields were wrong, never the content.
    const fields = parsed.error.issues.map((i) => i.path.join('.')).slice(0, 5).join(', ');
    throw new Error(`Gemini response did not match the expected format (${fields})`);
  }
  return { data: parsed.data, model };
}

async function waitUntilActive(file, signal) {
  const started = Date.now();
  let current = file;
  while (current.state === FileState.PROCESSING) {
    if (Date.now() - started > MAX_FILE_WAIT_MS) throw new Error('Gemini took too long to process the audio file');
    await sleep(2000, null, { signal });
    current = await ai.files.get({ name: current.name, config: { abortSignal: signal } });
  }
  if (current.state === FileState.FAILED) throw new Error('Gemini could not process the audio file');
  return current;
}

// ---------- Public API ----------

/** Returns the audio as a request part: inline when small, otherwise via the Files API. */
async function audioPart(audioPath, mimeType, signal) {
  const { size } = await fs.stat(audioPath);
  if (size <= MAX_INLINE_BYTES) {
    const data = await fs.readFile(audioPath, { signal });
    return { part: createPartFromBase64(data.toString('base64'), mimeType), uploaded: null };
  }
  const uploaded = await ai.files.upload({ file: audioPath, config: { mimeType, abortSignal: signal } });
  try {
    const file = await waitUntilActive(uploaded, signal);
    return { part: createPartFromUri(file.uri, file.mimeType), uploaded };
  } catch (err) {
    await deleteUploaded(uploaded);
    throw err;
  }
}

async function deleteUploaded(uploaded) {
  if (!uploaded?.name) return;
  // Don't wait the default 48 hours: remove the audio from Google now.
  await ai.files.delete({ name: uploaded.name }).catch((err) => {
    console.warn(`Could not delete Gemini file (${err.name})`);
  });
}

export async function analyseAudio(audioPath, options = {}) {
  const { mimeType = 'audio/mpeg', signal, part = 1, parts = 1, startSeconds = 0, durationSeconds = 0 } = options;
  let uploaded = null;
  try {
    const audio = await audioPart(audioPath, mimeType, signal);
    uploaded = audio.uploaded;
    const prompt = buildPartPrompt({ part, parts, startSeconds, durationSeconds });
    const { data: result, model } = await generateJson(
      createUserContent([audio.part, prompt]),
      PART_RESPONSE_SCHEMA,
      partSchema,
      signal,
    );
    result.model = model;
    // Gates marked firstPartOnly can only be judged at the beginning of the class.
    if (part > 1) {
      result.gates = result.gates.filter((g) => !GATES.find((d) => d.key === g.key)?.firstPartOnly);
    }
    return result;
  } catch (err) {
    throw normaliseError(err);
  } finally {
    await deleteUploaded(uploaded);
  }
}

/**
 * Rates the whole class from the per-part findings (text only, no audio).
 * Returns { criteria: [{ key, observed, score, rationale }], summary, strengths, improvements }.
 */
export async function rateWholeClass(partsSummary, triggeredGates, { signal } = {}) {
  try {
    const { data } = await generateJson(
      buildClassPrompt(partsSummary, triggeredGates),
      CLASS_RESPONSE_SCHEMA,
      classSchema,
      signal,
    );
    return data;
  } catch (err) {
    throw normaliseError(err);
  }
}
