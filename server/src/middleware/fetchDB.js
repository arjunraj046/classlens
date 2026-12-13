import mongoose from 'mongoose';
import { Assessment } from '../model/assessment.model.js';
import { AnalysisError } from '../model/errorLog.model.js';

// Database reads. Controllers check that MongoDB is connected before calling these.

const LIST_LIMIT = 50;

function toPublic({ _id, ...rest }) {
  return { id: String(_id), ...rest };
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Assessments newest first, summary fields only, up to 50.
 * filters: { search, label, from, to } (checked in controller/assessment.controller.js). search matches
 * class name or ID, case-insensitive; from/to are Dates on createdAt.
 */
export async function fetchAssessments({ search, label, from, to } = {}) {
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
export async function fetchAssessmentById(id) {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Assessment.findById(id).lean();
  return doc ? toPublic(doc) : null;
}

/** Latest failed assessments, newest first, up to 50. */
export async function fetchRecentErrors() {
  const docs = await AnalysisError.find().sort({ createdAt: -1 }).limit(LIST_LIMIT).lean();
  return docs.map(toPublic);
}
