import fs from 'node:fs/promises';
import { env } from '../config/env.js';
import { PART_TARGET_SECONDS } from '../config/rubric.js';
import { extractAudio, splitAudio } from './audioService.js';
import { analyseAudio, rateWholeClass } from './geminiService.js';
import { calculateScore, combineParts } from './scoringService.js';

// Tuned for a small shared server (2 CPU cores, also running another app):
// ffmpeg work is CPU-bound, so at most MAX_ACTIVE_ASSESSMENTS run at once and the
// rest wait in a queue. Gemini calls are network-bound, so parts run in parallel.
const MAX_ACTIVE_ASSESSMENTS = 2;
const PART_CONCURRENCY = 3;

/**
 * Runs the full assessment on one recording:
 *   extract audio -> split into ~15 min parts -> Gemini rates the parts (in parallel) ->
 *   combine in code -> Gemini rates the whole class from all part findings (text only) ->
 *   label calculated in code.
 *
 * Does not save anything and does not delete the input file (the caller owns it).
 * All audio temp files are deleted here.
 *
 * onStage(stage, detail?) reports progress: 'extracting' | 'analysing' | 'scoring',
 * with detail such as "1 of 4 parts done" while analysing.
 * Aborting `signal` stops the pipeline; the services receive it too.
 * A failure while analysing a part carries err.stageDetail ("Part 2 of 4").
 */
export async function runPipeline(inputPath, { onStage = () => {}, signal } = {}) {
  if (!hasFreeSlot()) onStage('extracting', 'Waiting for another assessment to finish');
  await acquireSlot(signal);
  const tempFiles = new Set();
  try {
    signal?.throwIfAborted();
    onStage('extracting');
    const audio = await extractAudio(inputPath, { signal });
    tempFiles.add(audio.path);

    const segments = await splitAudio(audio, PART_TARGET_SECONDS, { signal });
    for (const s of segments) tempFiles.add(s.path);

    const total = segments.length;
    let done = 0;
    onStage('analysing', total > 1 ? `Analysing ${total} parts` : undefined);
    const parts = await mapWithLimit(segments, PART_CONCURRENCY, signal, async (segment, index, partSignal) => {
      try {
        const analysis = await analyseAudio(segment.path, {
          mimeType: audio.mimeType,
          part: index + 1,
          parts: total,
          startSeconds: segment.startSeconds,
          durationSeconds: segment.durationSeconds,
          signal: partSignal,
        });
        if (segment.path !== audio.path) await fs.rm(segment.path, { force: true }); // no longer needed
        done += 1;
        if (total > 1 && done < total) onStage('analysing', `${done} of ${total} parts done`);
        return { ...segment, analysis: shiftTimestamps(analysis, segment.startSeconds, index + 1) };
      } catch (err) {
        if (total > 1) err.stageDetail ??= `Part ${index + 1} of ${total}`;
        throw err;
      }
    });

    const combined = combineParts(parts);
    if (parts.length > 1) {
      signal?.throwIfAborted();
      onStage('analysing', 'Rating the whole class');
      await addWholeClassRating(combined, parts, signal);
    }

    signal?.throwIfAborted();
    onStage('scoring');
    return {
      ...calculateScore(combined),
      durationSeconds: audio.durationSeconds,
      // Usually one model; two if the fallback answered for some parts.
      model: [...new Set(parts.map((p) => p.analysis.model ?? env.GEMINI_MODEL))].join(', '),
      // Per-part scores, for the evaluation script only (not saved or sent to the browser).
      partScores: parts.map((p) => ({
        from: formatClock(p.startSeconds),
        scores: Object.fromEntries(p.analysis.criteria.map((c) => [c.key, c.observed ? c.score : null])),
        gates: p.analysis.gates.filter((g) => g.triggered).map((g) => g.key),
      })),
    };
  } finally {
    await Promise.all([...tempFiles].map((p) => fs.rm(p, { force: true })));
    releaseSlot();
  }
}

// ---------- Limits ----------

let active = 0;
const waiting = [];

function hasFreeSlot() {
  return active < MAX_ACTIVE_ASSESSMENTS;
}

/** Waits until fewer than MAX_ACTIVE_ASSESSMENTS are running. Rejects if `signal` aborts first. */
function acquireSlot(signal) {
  signal?.throwIfAborted();
  if (hasFreeSlot()) {
    active += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const entry = { resolve };
    waiting.push(entry);
    signal?.addEventListener(
      'abort',
      () => {
        const i = waiting.indexOf(entry);
        if (i !== -1) {
          waiting.splice(i, 1);
          reject(signal.reason);
        }
      },
      { once: true },
    );
  });
}

/** Hands the slot to the next waiting assessment, or frees it. */
function releaseSlot() {
  const next = waiting.shift();
  if (next) next.resolve();
  else active -= 1;
}

/**
 * Runs fn(item, index) for every item, at most `limit` at a time, and returns the
 * results in order. If one fails, the others are aborted and the first error is thrown.
 */
async function mapWithLimit(items, limit, signal, fn) {
  const stop = new AbortController();
  const combined = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  const results = new Array(items.length);
  let next = 0;

  async function worker() {
    while (next < items.length) {
      combined.throwIfAborted();
      const index = next;
      next += 1;
      results[index] = await fn(items[index], index, combined);
    }
  }

  try {
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  } catch (err) {
    stop.abort();
    throw err;
  }
  return results;
}

/**
 * Replaces the combined scores and text with Gemini's whole-class rating, made from the
 * findings of every part. Keeps the duration-weighted part averages if that step fails.
 */
async function addWholeClassRating(combined, parts, signal) {
  const partsSummary = parts.map((p, i) => ({
    part: i + 1,
    from: formatClock(p.startSeconds),
    to: formatClock(p.startSeconds + p.durationSeconds),
    summary: p.analysis.summary,
    criteria: p.analysis.criteria.map(({ key, observed, score, rationale, evidence }) => ({
      key,
      score: observed ? score : null,
      rationale,
      evidence,
    })),
    strengths: p.analysis.strengths,
    improvements: p.analysis.improvements,
  }));
  const triggeredGates = combined.gates
    .filter((g) => g.triggered)
    .map((g) => ({ key: g.key, evidence: g.evidence }));

  try {
    const rating = await rateWholeClass(partsSummary, triggeredGates, { signal });
    combined.summary = rating.summary;
    if (rating.strengths.length) combined.strengths = rating.strengths;
    if (rating.improvements.length) combined.improvements = rating.improvements;
    for (const rated of rating.criteria) {
      const criterion = combined.criteria.find((c) => c.key === rated.key);
      if (!criterion || !rated.observed || typeof rated.score !== 'number') continue;
      criterion.observed = true;
      criterion.score = rated.score;
      if (rated.rationale) criterion.rationale = rated.rationale;
    }
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn(`Whole-class rating failed, using part averages (${err.name})`);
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
