import fs from 'node:fs/promises';
import { runPipeline } from '../services/pipelineService.js';
import { saveAssessment } from '../services/assessmentService.js';

// POST /api/analyze
//
// Upload errors (401, 413, 415, 400) are returned as normal JSON responses
// before this runs. Once the upload is accepted, the response is a stream of
// newline-delimited JSON (NDJSON) so the client can show real progress:
//
//   {"stage":"extracting"}
//   {"stage":"analysing"}
//   {"stage":"scoring"}
//   {"type":"result","result":{...,"id":"..."|null}}
//   or, at any point: {"type":"error","status":429|500,"error":"message"}

const AI_BUSY_MESSAGE = 'The AI service is busy right now. Please wait a minute and try again.';
const GENERIC_MESSAGE = 'The class could not be assessed. Please try again.';

export async function analyze(req, res) {
  const uploadPath = req.file.path;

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

  try {
    const result = await runPipeline(uploadPath, {
      onStage: (stage) => send({ stage }),
      signal: controller.signal,
    });
    controller.signal.throwIfAborted();
    const id = await saveAssessment(result);
    send({ type: 'result', result: { ...result, id } });
  } catch (err) {
    if (controller.signal.aborted) {
      console.log('Analysis cancelled: the client disconnected');
      return;
    }
    // Log only the error's name/message; never request content or transcripts.
    console.error(`Analysis failed: ${err.name}: ${err.message}`);
    const busy = err.status === 429;
    send({
      type: 'error',
      status: busy ? 429 : 500,
      error: busy ? AI_BUSY_MESSAGE : GENERIC_MESSAGE,
    });
  } finally {
    await fs.rm(uploadPath, { force: true });
    res.end();
  }
}
