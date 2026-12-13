import mongoose from 'mongoose';
import { RETENTION_DAYS } from './assessment.model.js';

// One record per failed assessment, shown on the Error log page.
// Never store filenames, recordings or transcripts here: only what went wrong and where.

const analysisErrorSchema = new mongoose.Schema(
  {
    classTitle: { type: String, maxlength: 120 }, // entered by the user on upload
    classId: { type: String, maxlength: 40 },
    stage: { type: String }, // uploading | extracting | analysing | scoring | saving
    stageDetail: { type: String, maxlength: 50 }, // e.g. "Part 2 of 4"
    status: { type: Number }, // 429 (AI busy) or 500
    errorName: { type: String, maxlength: 100 },
    message: { type: String, maxlength: 500 },
    userMessage: { type: String, maxlength: 300 }, // what the user was shown
    fileSizeMb: { type: Number },
    secondsBeforeFailure: { type: Number },
    model: { type: String },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

analysisErrorSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 60 * 60 });

export const AnalysisError = mongoose.model('AnalysisError', analysisErrorSchema);
