import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

// Extracts the audio track from an uploaded recording with ffmpeg.
//
// Output: mono, 16 kHz, 32 kbps MP3 (about 14 MB per hour). Gemini reduces audio to
// 16 kbps mono internally, so higher quality would only cost upload time.
// The output is a temp file in os.tmpdir(); the caller deletes it in a finally block.
//
// Contract (used by pipelineService):
//   extractAudio(inputPath, { signal }) -> Promise<{ path, mimeType, durationSeconds }>
//   ffmpeg is killed and its output deleted if `signal` aborts.

const MIME_TYPE = 'audio/mpeg';

/** Error the user can understand; err.userMessage is shown instead of the generic message. */
function userError(message, userMessage) {
  const err = new Error(message);
  err.userMessage = userMessage;
  return err;
}

/** Runs a command and resolves with stdout; rejects with the end of stderr on failure. */
function run(command, args, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { signal, stdio: ['ignore', 'pipe', 'pipe'] });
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
