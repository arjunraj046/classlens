import { setTimeout as sleep } from 'node:timers/promises';
import { GoogleGenAI, FileState, createPartFromUri, createUserContent } from '@google/genai';
import { z } from 'zod';
import { env } from '../config/env.js';
import { CRITERIA, CRITERION_SCALE, GATES, SCALE_GUIDE } from '../config/rubric.js';

// Sends the extracted audio to Gemini and returns per-criterion ratings with evidence.
// The model never decides the final label; scoringService does that in code.
//
// Privacy: never log prompts, responses or transcripts. The audio is uploaded with
// the Files API and deleted from Google straight after the request (success or failure).
//
// Contract (used by pipelineService):
//   analyseAudio(audioPath, { mimeType, signal }) -> Promise<analysis>
//   analysis = { criteria: [{ key, observed, score, rationale, evidence[] }], gates: [...],
//                summary, strengths[], improvements[] }
//   Rate limits / overload throw an error with err.status = 429.

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

const MAX_FILE_WAIT_MS = 2 * 60 * 1000;

// ---------- Prompt ----------

function buildPrompt() {
  const criteria = CRITERIA.map((c) => `- ${c.key} (${c.label}): ${c.description}`).join('\n');
  const scale = Object.entries(SCALE_GUIDE)
    .map(([score, text]) => `  ${score} = ${text}`)
    .join('\n');
  const gates = GATES.map((g) => `- ${g.key} (${g.label}): ${g.description}`).join('\n');

  return `You are an experienced reviewer of online classes for children. Listen to this recording
of a class and assess the quality of teaching using ONLY what you can hear.

Rate each criterion from ${CRITERION_SCALE.min} to ${CRITERION_SCALE.max}:
${scale}

Criteria:
${criteria}

For every criterion:
- If the audio does not give enough evidence to judge it fairly, set "observed" to false and "score" to null.
- Otherwise set "observed" to true and give an integer score.
- Give a one or two sentence rationale.
- Give 1 to 3 pieces of evidence, each with the timestamp (mm:ss or h:mm:ss) and a short
  observation in your own words.

Also report whether each of these serious problems happened, with a timestamp and short
observation if it did:
${gates}

Then write a 2 to 3 sentence summary, 2 to 4 strengths and 2 to 4 concrete improvements.

Rules:
- Paraphrase. Never quote speech word for word and never include children's names or any
  personal details.
- Be fair and specific; do not reward or penalise things you cannot hear.
- Respond with JSON only, matching the schema.`;
}

const evidenceSchema = {
  type: 'object',
  properties: {
    timestamp: { type: 'string' },
    observation: { type: 'string' },
  },
  required: ['timestamp', 'observation'],
};

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    criteria: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', enum: CRITERIA.map((c) => c.key) },
          observed: { type: 'boolean' },
          score: {
            type: ['integer', 'null'],
            minimum: CRITERION_SCALE.min,
            maximum: CRITERION_SCALE.max,
          },
          rationale: { type: 'string' },
          evidence: { type: 'array', items: evidenceSchema },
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
          evidence: { type: 'array', items: evidenceSchema },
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

// Validates the model's JSON before scoring trusts it.
const evidence = z.object({ timestamp: z.string().default(''), observation: z.string() });
const analysisSchema = z.object({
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

// ---------- Gemini calls ----------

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

async function generate(file, signal) {
  const request = {
    model: env.GEMINI_MODEL,
    contents: createUserContent([createPartFromUri(file.uri, file.mimeType), buildPrompt()]),
    config: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseJsonSchema: RESPONSE_SCHEMA,
      maxOutputTokens: 8192,
      abortSignal: signal,
    },
  };

  try {
    return await ai.models.generateContent(request);
  } catch (err) {
    // One retry for temporary server-side errors (not rate limits).
    if (err?.status >= 500 && !signal?.aborted) {
      await sleep(5000, null, { signal });
      return ai.models.generateContent(request);
    }
    throw err;
  }
}

export async function analyseAudio(audioPath, { mimeType = 'audio/mpeg', signal } = {}) {
  let uploaded = null;
  try {
    uploaded = await ai.files.upload({ file: audioPath, config: { mimeType, abortSignal: signal } });
    const file = await waitUntilActive(uploaded, signal);
    const response = await generate(file, signal);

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
    const parsed = analysisSchema.safeParse(json);
    if (!parsed.success) {
      // Report only which fields were wrong, never the content.
      const fields = parsed.error.issues.map((i) => i.path.join('.')).slice(0, 5).join(', ');
      throw new Error(`Gemini response did not match the expected format (${fields})`);
    }
    return parsed.data;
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
