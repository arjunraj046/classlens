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
 */
export async function runPipeline(inputPath, { onStage = () => {} } = {}) {
  let audioPath = null;
  try {
    onStage('extracting');
    const audio = await extractAudio(inputPath);
    audioPath = audio.path;

    onStage('analysing');
    const analysis = await analyseAudio(audioPath);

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
