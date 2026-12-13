import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { userError } from './helper.js';

// Extracts the audio track from an uploaded recording with ffmpeg.
//
// Output: mono, 16 kHz, 32 kbps MP3 (about 14 MB per hour). Gemini reduces audio to
// 16 kbps mono internally, so higher quality would only cost upload time.
// The output is a temp file in os.tmpdir(); the caller deletes it in a finally block.
//
// Contract (used by pipeline.helper.js):
//   extractAudio(inputPath, { signal }) -> Promise<{ path, mimeType, durationSeconds }>
//   ffmpeg is killed and its output deleted if `signal` aborts.

const MIME_TYPE = 'audio/mpeg';
const PART_MARGIN_SECONDS = 2;
const MIN_PART_SECONDS = 5;

/** Runs a command and resolves with stdout; rejects with the end of stderr on failure. */
function run(command, args, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { signal, stdio: ['ignore', 'pipe', 'pipe'] });
    // Run below normal priority so other apps on a small shared server stay responsive.
    if (child.pid) {
      try {
        os.setPriority(child.pid, 10);
      } catch {
        // Not allowed on this system; run at normal priority.
      }
    }
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-2000); // keep only the end
    });
    child.on('error', (err) => {
      if (err.code === 'ENOENT') reject(new Error(`${command} is not installed or not on PATH`));
      else reject(err);
    });
    child.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`${command} exited with code ${code}: ${stderr.trim()}`));
    });
  });
}

async function hasAudioStream(inputPath, signal) {
  const out = await run(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', inputPath],
    signal,
  );
  return out.trim().length > 0;
}

async function durationSeconds(filePath, signal) {
  const out = await run(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath],
    signal,
  );
  const seconds = Number.parseFloat(out);
  return Number.isFinite(seconds) ? Math.round(seconds) : null;
}

/**
 * Splits extracted audio into roughly equal parts of about `targetSeconds`.
 * Short audio (under 1.5x the target) stays as one part: the original file is returned.
 * Part files are temp files in os.tmpdir(); the caller deletes them.
 *
 * Returns [{ path, startSeconds, durationSeconds }] in order.
 */
export async function splitAudio(audio, targetSeconds, { signal } = {}) {
  const total = audio.durationSeconds;
  const count = Math.max(1, Math.round(total / targetSeconds));
  if (count === 1 || total < targetSeconds * 1.5) {
    return [{ path: audio.path, startSeconds: 0, durationSeconds: total }];
  }

  // A small margin, so the last fraction of a second (MP3 padding, rounding) stays
  // in the last part instead of becoming an extra, empty part.
  const partSeconds = Math.ceil(total / count) + PART_MARGIN_SECONDS;
  const prefix = path.join(os.tmpdir(), `classlens-${crypto.randomUUID()}-part`);
  try {
    await run(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', audio.path,
        '-f', 'segment', '-segment_time', String(partSeconds), '-c', 'copy', `${prefix}%03d.mp3`],
      signal,
    );
  } catch (err) {
    await removeParts(prefix);
    throw err;
  }

  const dir = path.dirname(prefix);
  const base = path.basename(prefix);
  const files = (await fs.readdir(dir)).filter((f) => f.startsWith(base)).sort();
  const parts = [];
  let start = 0;
  for (const file of files) {
    const partPath = path.join(dir, file);
    const seconds = (await durationSeconds(partPath, signal)) ?? partSeconds;
    if (seconds < MIN_PART_SECONDS && parts.length > 0) {
      // Safety net: never send a few seconds of leftover audio as its own part.
      await fs.rm(partPath, { force: true });
      continue;
    }
    parts.push({ path: partPath, startSeconds: start, durationSeconds: seconds });
    start += seconds;
  }
  return parts;
}

async function removeParts(prefix) {
  const dir = path.dirname(prefix);
  const base = path.basename(prefix);
  const files = (await fs.readdir(dir)).filter((f) => f.startsWith(base));
  await Promise.all(files.map((f) => fs.rm(path.join(dir, f), { force: true })));
}

export async function extractAudio(inputPath, { signal } = {}) {
  let hasAudio;
  try {
    hasAudio = await hasAudioStream(inputPath, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    throw userError(
      `Could not read the recording: ${err.message}`,
      'This file could not be read. It may be damaged or not a real video/audio file.',
    );
  }
  if (!hasAudio) {
    throw userError('Recording has no audio stream', 'This recording has no audio track, so it cannot be assessed.');
  }

  const outputPath = path.join(os.tmpdir(), `classlens-${crypto.randomUUID()}.mp3`);
  try {
    await run(
      'ffmpeg',
      ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', inputPath,
        '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libmp3lame', '-b:a', '32k', outputPath],
      signal,
    );
    const seconds = await durationSeconds(outputPath, signal);
    if (!seconds) {
      throw userError('Extracted audio is empty', 'The recording seems to contain no usable audio.');
    }
    return { path: outputPath, mimeType: MIME_TYPE, durationSeconds: seconds };
  } catch (err) {
    await fs.rm(outputPath, { force: true });
    throw err;
  }
}
