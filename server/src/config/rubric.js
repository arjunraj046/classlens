// Assessment rubric: the single source of truth for the Gemini prompt, the
// scoring code and the labels in the UI.
//
// PLACEHOLDER: replace the criteria, weights, bands and gates with the rubric
// derived from the reviewers' notes. The code reads everything from here.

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

export const SCALE_GUIDE = {
  1: 'Very poor: clearly absent or harmful to learning',
  2: 'Weak: present but with frequent problems',
  3: 'Adequate: acceptable with noticeable room to improve',
  4: 'Good: consistently solid with minor issues',
  5: 'Excellent: consistently strong, a model example',
};

// Labels from worst to best.
export const LABELS = ['Poor', 'Average', 'Good', 'Excellent'];

// Final weighted score (0-100) maps to a label. Ordered highest first.
export const RATING_BANDS = [
  { rating: 'Excellent', minScore: 85 },
  { rating: 'Good', minScore: 70 },
  { rating: 'Average', minScore: 50 },
  { rating: 'Poor', minScore: 0 },
];

// Gates: serious problems that cap the label however good the average is.
// The model reports whether each one happened (with evidence); code applies the cap.
export const GATES = [
  {
    key: 'safety_or_conduct',
    label: 'Safety or conduct concern',
    description:
      'Inappropriate language, shouting at or belittling a child, or anything unsafe for children.',
    maxLabel: 'Poor',
  },
  {
    key: 'major_technical_problems',
    label: 'Major technical problems',
    description:
      'The teacher is inaudible, cut off or frozen for long stretches, so a large part of the lesson is lost.',
    maxLabel: 'Average',
  },
  {
    key: 'very_low_participation',
    label: 'Very low participation',
    description: 'Children almost never speak; the class is essentially a monologue by the teacher.',
    maxLabel: 'Average',
  },
];

// Below this share of observable criteria, the result is too thin to score.
export const MIN_COVERAGE = 0.4;
