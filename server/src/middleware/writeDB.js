import { isDbConnected } from '../config/db.config.js';
import { Assessment } from '../model/assessment.model.js';
import { AnalysisError } from '../model/errorLog.model.js';

// Database writes. Both functions do nothing without a database and never throw:
// saving is optional, so a database problem must never break an assessment.

/**
 * Saves an analysis result. Returns the new id as a string, or null if not saved.
 * Only the whitelisted fields below are stored.
 */
export async function saveAssessment(result) {
  if (!isDbConnected()) return null;

  try {
    const doc = await Assessment.create({
      classTitle: result.classTitle,
      classId: result.classId,
      label: result.label,
      score: result.score,
      scoreOutOf100: result.scoreOutOf100,
      coverage: result.coverage,
      gatesTriggered: result.gatesTriggered,
      summary: result.summary,
      strengths: result.strengths,
      improvements: result.improvements,
      criteria: (result.criteria ?? []).map((c) => ({
        key: c.key,
        status: c.status,
        score: c.score,
        rationale: c.rationale,
        evidence: (c.evidence ?? []).map((e) => ({
          timestamp: e.timestamp,
          observation: e.observation,
        })),
      })),
      durationSeconds: result.durationSeconds,
      model: result.model,
    });
    return doc.id;
  } catch (err) {
    // Log only the error type: validation messages can echo field values.
    console.warn(`Could not save assessment (${err.name}). Returning result without saving.`);
    return null;
  }
}

/**
 * Records a failed assessment for the Error log page.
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
