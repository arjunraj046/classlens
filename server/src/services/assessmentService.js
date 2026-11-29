import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import { Assessment } from '../models/Assessment.js';

const RECENT_LIMIT = 20;

/**
 * Saves an analysis result if the database is connected.
 * Never throws: returns the new id as a string, or null if not saved.
 * Only the whitelisted fields below are stored.
 */
export async function saveAssessment(result) {
  if (!isDbConnected()) return null;

  try {
    const doc = await Assessment.create({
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

/** Latest assessments, newest first, summary fields only. */
export async function listRecentAssessments() {
  const docs = await Assessment.find({}, 'label scoreOutOf100 createdAt')
    .sort({ createdAt: -1 })
    .limit(RECENT_LIMIT)
    .lean();
  return docs.map(toPublic);
}

/** One full assessment, or null if the id is invalid or not found. */
export async function getAssessmentById(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Assessment.findById(id).lean();
  return doc ? toPublic(doc) : null;
}

function toPublic({ _id, ...rest }) {
  return { id: String(_id), ...rest };
}
