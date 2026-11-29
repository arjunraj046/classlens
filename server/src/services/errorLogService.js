import { isDbConnected } from '../config/db.js';
import { AnalysisError } from '../models/AnalysisError.js';
import { explainError } from './errorExplainer.js';

const RECENT_LIMIT = 50;

/**
 * Records a failed assessment if the database is connected. Never throws.
 * Messages are truncated; callers must not pass filenames or transcript content.
 */
export async function recordAnalysisError(entry) {
  if (!isDbConnected()) return;
  try {
    await AnalysisError.create({
      classTitle: entry.classTitle,
      classId: entry.classId,
      stage: entry.stage,
      stageDetail: entry.stageDetail,
      status: entry.status,
      errorName: String(entry.errorName ?? 'Error').slice(0, 100),
      message: String(entry.message ?? '').slice(0, 500),
      userMessage: entry.userMessage,
      fileSizeMb: entry.fileSizeMb,
      secondsBeforeFailure: entry.secondsBeforeFailure,
      model: entry.model,
    });
  } catch (err) {
    console.warn(`Could not record analysis error (${err.name}).`);
  }
}

/** Latest errors, newest first, each with a plain-language explanation. */
export async function listRecentErrors() {
  const docs = await AnalysisError.find().sort({ createdAt: -1 }).limit(RECENT_LIMIT).lean();
  return docs.map(({ _id, ...rest }) => ({ id: String(_id), ...rest, explanation: explainError(rest) }));
}
