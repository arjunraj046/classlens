import fs from 'node:fs/promises';
import { env } from '../config/env.js';
import { PART_TARGET_SECONDS } from '../config/rubric.js';
import { extractAudio, splitAudio } from './audioService.js';
import { analyseAudio, writeOverallFeedback } from './geminiService.js';
import { calculateScore, combineParts } from './scoringService.js';

/**
 * Runs the full assessment on one recording:
 *   extract audio -> split into ~15 min parts -> Gemini rates each part ->
 *   combine in code -> Gemini writes overall feedback (text only) -> score in code.
 *
 * Does not save anything and does not delete the input file (the caller owns it).
 * All audio temp files are deleted here.
 *
 * onStage(stage, detail?) reports progress: 'extracting' | 'analysing' | 'scoring',
 * with detail such as "Part 2 of 4" while analysing.
 * Aborting `signal` stops the pipeline; the services receive it too.
 */
export async function runPipeline(inputPath, { onStage = () => {}, signal } = {}) {
  const tempFiles = new Set();
  try {
    signal?.throwIfAborted();
    onStage('extracting');
    const audio = await extractAudio(inputPath, { signal });
    tempFiles.add(audio.path);

    const segments = await splitAudio(audio, PART_TARGET_SECONDS, { signal });
    for (const s of segments) tempFiles.add(s.path);

    const parts = [];
    for (const [index, segment] of segments.entries()) {
      signal?.throwIfAborted();
      onStage('analysing', segments.length > 1 ? `Part ${index + 1} of ${segments.length}` : undefined);
      const analysis = await analyseAudio(segment.path, {
        mimeType: audio.mimeType,
        part: index + 1,
        parts: segments.length,
        startSeconds: segment.startSeconds,
        durationSeconds: segment.durationSeconds,
        signal,
      });
      parts.push({ ...segment, analysis: shiftTimestamps(analysis, segment.startSeconds, index + 1) });
      if (segment.path !== audio.path) await fs.rm(segment.path, { force: true }); // no longer needed
    }

    const combined = combineParts(parts);
    if (parts.length > 1) {
      signal?.throwIfAborted();
      onStage('analysing', 'Combining the parts');
      await addOverallFeedback(combined, parts, signal);
    }

    signal?.throwIfAborted();
    onStage('scoring');
    return {
      ...calculateScore(combined),
      durationSeconds: audio.durationSeconds,
      model: env.GEMINI_MODEL,
    };
  } finally {
    await Promise.all([...tempFiles].map((p) => fs.rm(p, { force: true })));
  }
}

/** Replaces the combined text fields with Gemini's whole-class feedback; keeps the fallback on failure. */
async function addOverallFeedback(combined, parts, signal) {
  const partsSummary = parts.map((p, i) => ({
    part: i + 1,
    from: formatClock(p.startSeconds),
    to: formatClock(p.startSeconds + p.durationSeconds),
    summary: p.analysis.summary,
    criteria: p.analysis.criteria.map(({ key, score, rationale, evidence }) => ({ key, score, rationale, evidence })),
    strengths: p.analysis.strengths,
    improvements: p.analysis.improvements,
  }));

  try {
    const feedback = await writeOverallFeedback(combined, partsSummary, { signal });
    combined.summary = feedback.summary;
    if (feedback.strengths.length) combined.strengths = feedback.strengths;
    if (feedback.improvements.length) combined.improvements = feedback.improvements;
    for (const { key, rationale } of feedback.rationales) {
      const criterion = combined.criteria.find((c) => c.key === key);
      if (criterion?.observed && rationale) criterion.rationale = rationale;
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn(`Overall feedback failed, using per-part text (${err.name})`);
  }
}

// ---------- Timestamps ----------

function parseClock(text) {
  const match = /^(?:(\d+):)?(\d{1,2}):(\d{2})$/.exec(String(text).trim());
  if (!match) return null;
  const [, h = '0', m, s] = match;
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${String(m).padStart(2, '0')}:${sec}`;
}

/** Converts timestamps relative to a part into timestamps in the full recording. */
function shiftTimestamps(analysis, offsetSeconds, partNumber) {
  if (!offsetSeconds) return analysis;
  const shift = (items) =>
    items.map((e) => {
      const seconds = parseClock(e.timestamp);
      return { ...e, timestamp: seconds === null ? `Part ${partNumber} ${e.timestamp}`.trim() : formatClock(seconds + offsetSeconds) };
    });
  return {
    ...analysis,
    criteria: analysis.criteria.map((c) => ({ ...c, evidence: shift(c.evidence) })),
    gates: analysis.gates.map((g) => ({ ...g, evidence: shift(g.evidence) })),
  };
}
