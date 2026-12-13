import fs from 'node:fs/promises';
import { CONFIG } from '../config/config.js';
import { runPipeline } from '../helper/pipeline.helper.js';
import { recordAnalysisError, saveAssessment } from '../middleware/writeDB.js';

// POST /api/analyze
//
// The token (middleware/token.js) and the upload (middleware/upload.js) are
// handled before this runs; their errors (401, 413, 415, 400) are normal JSON responses. Once the upload is accepted, the response is a stream of
// newline-delimited JSON (NDJSON) so the client can show real progress:
//
//   {"stage":"extracting"}
//   {"stage":"analysing","detail":"Part 1 of 4"}   (detail is optional)
//   {"stage":"scoring"}
//   {"type":"ping"}                                (every 20 s, keeps proxies and mobile networks from timing out)
//   {"type":"result","result":{...,"id":"..."|null}}
//   or, at any point: {"type":"error","status":429|500,"error":"message"}
//
// Failures are recorded for the Error log page (no filenames or content).

const AI_BUSY_MESSAGE = 'The AI service is busy right now. Please wait a minute and try again.';
const GENERIC_MESSAGE = 'The class could not be assessed. Please try again.';

/** Trims a text field from the upload form; empty becomes undefined. */
function textField(value, maxLength) {
  const text = typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
  return text || undefined;
}

export async function analyze(req, res) {
  const uploadPath = req.file.path;
  // Entered by the user to identify the class (the filename is never used).
  const classInfo = {
    classTitle: textField(req.body?.classTitle, 120),
    classId: textField(req.body?.classId, 40),
  };
  const startedAt = Date.now();
  let stage = 'uploading';
  let stageDetail;

  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Accel-Buffering', 'no'); // don't let reverse proxies buffer the stream
  const send = (event) => res.write(`${JSON.stringify(event)}\n`);

  // If the browser goes away (tab closed, Cancel pressed), stop working on it:
  // no wasted Gemini quota, and nothing is saved for a result nobody will see.
  const controller = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });
  const heartbeat = setInterval(() => send({ type: 'ping' }), 20_000);

  try {
    const { partScores, ...result } = await runPipeline(uploadPath, {
      onStage: (next, detail) => {
        stage = next;
        stageDetail = detail;
        send(detail ? { stage: next, detail } : { stage: next });
      },
      signal: controller.signal,
    });
    controller.signal.throwIfAborted();
    stage = 'saving';
    const full = { ...classInfo, ...result };
    const id = await saveAssessment(full);
    send({ type: 'result', result: { ...full, id, createdAt: new Date().toISOString() } });
  } catch (err) {
    if (controller.signal.aborted) {
      console.log('Analysis cancelled: the client disconnected');
      return;
    }
    // Log only the error's name/message; never request content or transcripts.
    console.error(`Analysis failed at ${stage}: ${err.name}: ${err.message}`);
    const busy = err.status === 429;
    const status = busy ? 429 : 500;
    // Services attach a specific, safe message for problems the user can fix (e.g. no audio track).
    const userMessage = busy ? AI_BUSY_MESSAGE : err.userMessage || GENERIC_MESSAGE;

    send({ type: 'error', status, error: userMessage });

    await recordAnalysisError({
      ...classInfo,
      stage,
      stageDetail: err.stageDetail ?? stageDetail,
      status,
      errorName: err.name,
      message: err.message,
      userMessage,
      fileSizeMb: Math.round((req.file.size / (1024 * 1024)) * 10) / 10,
      secondsBeforeFailure: Math.round((Date.now() - startedAt) / 100) / 10,
      model: CONFIG.GEMINI_MODEL,
    });
  } finally {
    clearInterval(heartbeat);
    await fs.rm(uploadPath, { force: true });
    res.end();
  }
}
