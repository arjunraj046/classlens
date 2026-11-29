import { setTimeout as sleep } from 'node:timers/promises';
import { GoogleGenAI, FileState, createPartFromUri, createUserContent } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env.js';
import {
  CALIBRATION_NOTES,
  CLASS_CONTEXT,
  CRITERIA,
  CRITERION_SCALE,
  GATES,
  SCALE_GUIDE,
} from '../config/rubric.js';

// Talks to Gemini. The model never decides the final label; scoringService does that.
//
//   analyseAudio(audioPath, { mimeType, part, parts, startSeconds, durationSeconds, signal })
//     Rates one part of the class (audio) against every criterion and gate.
//     Timestamps in the result are relative to the start of that audio file.
//   writeOverallFeedback(combined, partsSummary, { signal })
//     Text-only: turns the per-part findings into one summary, strengths,
//     improvements and a rationale per criterion. Scores are already fixed.
//
// Privacy: never log prompts, responses or transcripts. Audio is uploaded with the
// Files API and deleted from Google straight after each request (success or failure).
// Rate limits / overload throw an error with err.status = 429.

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
const MAX_FILE_WAIT_MS = 2 * 60 * 1000;

function clock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${String(m).padStart(2, '0')}:${sec}`;
}

// ---------- Part analysis (audio) ----------

function buildPartPrompt({ part, parts, startSeconds, durationSeconds }) {
  const criteria = CRITERIA.map((c) => `- ${c.key} (${c.label}): ${c.description}`).join('\n');
  const scale = Object.entries(SCALE_GUIDE)
    .map(([score, text]) => `  ${score} = ${text}`)
    .join('\n');
  const gates = GATES.filter((g) => !g.firstPartOnly || part === 1)
    .map((g) => `- ${g.key} (${g.label}): ${g.description}`)
    .join('\n');
  const context =
    parts > 1
      ? `This audio is part ${part} of ${parts} of one class, covering ${clock(startSeconds)} to ` +
        `${clock(startSeconds + durationSeconds)} of the full recording. Judge only this part.`
      : 'This audio is the whole class.';

  const notes = CALIBRATION_NOTES.map((n) => `- ${n}`).join('\n');

  return `You are a strict, experienced reviewer of online classes for children. Listen to this
recording and assess the quality of teaching using ONLY what you can hear.

${CLASS_CONTEXT}

${context}

Listen to the WHOLE audio, from the first minute to the last, before rating. Problems in
the middle or at the end matter as much as the opening.

Rate each criterion from ${CRITERION_SCALE.min} to ${CRITERION_SCALE.max}:
${scale}

Calibration: most classes deserve a 3. Give 4 only if the criterion is consistently solid
throughout this audio, and 5 only for an exceptional, model example. What experienced
reviewers of these classes look for:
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
short observation if it did:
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

// ---------- Overall feedback (text only) ----------

const FEEDBACK_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    strengths: { type: 'array', items: { type: 'string' } },
    improvements: { type: 'array', items: { type: 'string' } },
    rationales: {
      type: 'array',
      items: {
        type: 'object',
        properties: { key: { type: 'string', enum: CRITERIA.map((c) => c.key) }, rationale: { type: 'string' } },
        required: ['key', 'rationale'],
      },
    },
  },
  required: ['summary', 'strengths', 'improvements', 'rationales'],
};

const feedbackSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()).default([]),
  improvements: z.array(z.string()).default([]),
  rationales: z.array(z.object({ key: z.string(), rationale: z.string() })).default([]),
});

function buildFeedbackPrompt(combined, partsSummary) {
  return `You are writing the final feedback for an online children's class that was reviewed
in ${partsSummary.length} parts. The scores below are FINAL (calculated in code); do not change them.

Write:
- a 2 to 4 sentence overall summary that reflects the whole class, including how it changed over time,
- 2 to 4 strengths and 2 to 4 concrete improvements for the class as a whole,
- for each criterion, a one or two sentence rationale consistent with its final score,
  mentioning where in the class things went well or badly.

Paraphrase only; no quotes, no children's names. Respond with JSON only.

Final criterion scores (1-5, null = not observed):
${JSON.stringify(combined.criteria.map((c) => ({ key: c.key, score: c.score })))}

Serious problems detected:
${JSON.stringify(combined.gates.filter((g) => g.triggered).map((g) => ({ key: g.key, evidence: g.evidence })))}

Findings per part:
${JSON.stringify(partsSummary)}`;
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

async function generateJson(contents, responseJsonSchema, zodSchema, signal) {
  const request = {
    model: env.GEMINI_MODEL,
    contents,
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseJsonSchema,
      maxOutputTokens: 8192,
      abortSignal: signal,
    },
  };

  // Retry temporary server-side errors (e.g. 503 "high demand"), not rate limits (429).
  const retryDelaysMs = [5000, 15000];
  let response;
  for (let attempt = 0; ; attempt += 1) {
    try {
      response = await ai.models.generateContent(request);
      break;
    } catch (err) {
      const temporary = err?.status >= 500 && !signal?.aborted;
      if (!temporary || attempt >= retryDelaysMs.length) throw err;
      await sleep(retryDelaysMs[attempt], null, { signal });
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
  return parsed.data;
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

export async function analyseAudio(audioPath, options = {}) {
  const { mimeType = 'audio/mpeg', signal, part = 1, parts = 1, startSeconds = 0, durationSeconds = 0 } = options;
  let uploaded = null;
  try {
    uploaded = await ai.files.upload({ file: audioPath, config: { mimeType, abortSignal: signal } });
    const file = await waitUntilActive(uploaded, signal);
    const prompt = buildPartPrompt({ part, parts, startSeconds, durationSeconds });
    const result = await generateJson(
      createUserContent([createPartFromUri(file.uri, file.mimeType), prompt]),
      PART_RESPONSE_SCHEMA,
      partSchema,
      signal,
    );
    // Late start can only be judged at the beginning of the class.
    if (part > 1) {
      result.gates = result.gates.filter((g) => !GATES.find((d) => d.key === g.key)?.firstPartOnly);
    }
    return result;
  } catch (err) {
    throw normaliseError(err);
  } finally {
    if (uploaded?.name) {
      // Don't wait the default 48 hours: remove the audio from Google now.
      await ai.files.delete({ name: uploaded.name }).catch((err) => {
        console.warn(`Could not delete Gemini file (${err.name})`);
      });
    }
  }
}

export async function writeOverallFeedback(combined, partsSummary, { signal } = {}) {
  try {
    return await generateJson(buildFeedbackPrompt(combined, partsSummary), FEEDBACK_RESPONSE_SCHEMA, feedbackSchema, signal);
  } catch (err) {
    throw normaliseError(err);
  }
}
