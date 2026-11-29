import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import { Assessment } from '../models/Assessment.js';

const LIST_LIMIT = 50;

/**
 * Saves an analysis result if the database is connected.
 * Never throws: returns the new id as a string, or null if not saved.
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

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Assessments newest first, summary fields only.
 * filters: { search, label, from, to } — search matches class name or ID
 * (case-insensitive); from/to are Dates on createdAt.
 */
export async function listAssessments({ search, label, from, to } = {}) {
  const query = {};
  if (search) {
    const pattern = new RegExp(escapeRegex(search), 'i');
    query.$or = [{ classTitle: pattern }, { classId: pattern }];
  }
  if (label) query.label = label;
  if (from || to) {
    query.createdAt = {};
    if (from) query.createdAt.$gte = from;
    if (to) query.createdAt.$lte = to;
  }

  const docs = await Assessment.find(query, 'classTitle classId label scoreOutOf100 durationSeconds createdAt')
    .sort({ createdAt: -1 })
    .limit(LIST_LIMIT)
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
