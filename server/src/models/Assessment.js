import mongoose from 'mongoose';

// Stores assessment results only. Never store filenames, recordings, audio or
// transcripts here. Evidence is a short observation plus a timestamp, not a quote.
// The schema is strict, so any field not listed below is dropped on save.

export const RETENTION_DAYS = 30;

const evidenceSchema = new mongoose.Schema(
  {
    timestamp: { type: String }, // e.g. "12:34"
    observation: { type: String, required: true, maxlength: 1000 },
  },
  { _id: false },
);

const criterionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    status: { type: String },
    score: { type: Number },
    rationale: { type: String, maxlength: 2000 },
    evidence: { type: [evidenceSchema], default: [] },
  },
  { _id: false },
);

const assessmentSchema = new mongoose.Schema(
  {
    // Entered by the user on upload to identify the class (never the filename).
    classTitle: { type: String, trim: true, maxlength: 120 },
    classId: { type: String, trim: true, maxlength: 40 },
    label: {
      type: String,
      enum: ['Poor', 'Average', 'Good', 'Excellent'],
      required: true,
    },
    score: { type: Number, required: true },
    scoreOutOf100: { type: Number, required: true, min: 0, max: 100 },
    coverage: { type: Number },
    gatesTriggered: { type: [String], default: [] },
    summary: { type: String, maxlength: 4000 },
    strengths: { type: [String], default: [] },
    improvements: { type: [String], default: [] },
    criteria: { type: [criterionSchema], default: [] },
    durationSeconds: { type: Number },
    model: { type: String },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

// MongoDB deletes each record automatically 30 days after it was created.
assessmentSchema.index({ createdAt: 1 }, { expireAfterSeconds: RETENTION_DAYS * 24 * 60 * 60 });

export const Assessment = mongoose.model('Assessment', assessmentSchema);
