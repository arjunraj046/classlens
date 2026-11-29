// Assessment rubric. Gemini rates each criterion; scoringService combines the
// ratings into a final score in code.
//
// PLACEHOLDER: criteria, weights and thresholds will be finalised in a later step.

export const CRITERIA = [
  {
    key: 'engagement',
    label: 'Student engagement',
    weight: 0.25,
    description: 'Children participate actively, respond to questions and stay attentive.',
  },
  {
    key: 'clarity',
    label: 'Clarity of instruction',
    weight: 0.25,
    description: 'Explanations are clear, age-appropriate and well structured.',
  },
  {
    key: 'interaction',
    label: 'Teacher-student interaction',
    weight: 0.2,
    description: 'Teacher asks questions, gives feedback and encourages every child.',
  },
  {
    key: 'pacing',
    label: 'Pacing and structure',
    weight: 0.15,
    description: 'Lesson has a clear beginning, middle and end with sensible pacing.',
  },
  {
    key: 'tone',
    label: 'Tone and encouragement',
    weight: 0.15,
    description: 'Warm, patient, positive tone; mistakes handled supportively.',
  },
];

// Each criterion is scored on this scale by the model.
export const CRITERION_SCALE = { min: 1, max: 5 };

// Final weighted score (0-100) maps to a rating band. Ordered highest first.
export const RATING_BANDS = [
  { rating: 'Excellent', minScore: 85 },
  { rating: 'Good', minScore: 70 },
  { rating: 'Average', minScore: 50 },
  { rating: 'Poor', minScore: 0 },
];
