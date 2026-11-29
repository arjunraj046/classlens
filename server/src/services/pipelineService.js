import fs from 'node:fs/promises';
import { env } from '../config/env.js';
import { extractAudio } from './audioService.js';
import { analyseAudio } from './geminiService.js';
import { calculateScore } from './scoringService.js';

/**
 * Runs the full assessment on one recording: extract audio -> Gemini -> score.
 * Does not save anything and does not delete the input file (the caller owns it).
 * The extracted audio is a temp file and is always deleted here.
 *
 * onStage('extracting' | 'analysing' | 'scoring') reports progress.
 * Aborting `signal` stops the pipeline (e.g. the browser disconnected); the
 * services receive it too, so they can stop ffmpeg or the Gemini request.
 */
export async function runPipeline(inputPath, { onStage = () => {}, signal } = {}) {
  let audioPath = null;
  try {
    signal?.throwIfAborted();
    onStage('extracting');
    const audio = await extractAudio(inputPath, { signal });
    audioPath = audio.path;

    signal?.throwIfAborted();
    onStage('analysing');
    const analysis = await analyseAudio(audioPath, { mimeType: audio.mimeType, signal });

    signal?.throwIfAborted();
    onStage('scoring');
    return {
      ...calculateScore(analysis),
      durationSeconds: audio.durationSeconds,
      model: env.GEMINI_MODEL,
    };
  } finally {
    if (audioPath) await fs.rm(audioPath, { force: true });
  }
}
