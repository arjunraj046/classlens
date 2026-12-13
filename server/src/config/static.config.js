// Fixed assessment settings (the "rubric", i.e. the marking scheme): what is rated,
// the weights, the 1-5 scale, the gates and the score bands. Used by the Gemini
// prompt (gemini.helper.js) and the scoring code (scoring.helper.js), so both
// always use the same criteria.
//
// Derived from eight reviewer-labelled example classes (2 Excellent, 2 Good,
// 2 Weak, 2 Known quality issues). Only the lessons learned are kept here; the
// example recordings and transcripts are not stored anywhere in this project.
// Tune weights, bands and gates with server/scripts/evaluate.js.

// What these classes look like, so the model judges them in context.
export const CLASS_CONTEXT =
  'These are live online group classes for children (mostly chess), taught over Zoom. ' +
  'A typical class has a warm-up (recap or a puzzle race), a teaching segment, guided ' +
  'practice where children answer puzzles in turn, and often ends with games or a tournament.';

// Lessons from the reviewer labels, given to the model as calibration.
export const CALIBRATION_NOTES = [
  'Quiet independent practice (puzzle races, games, tournaments) after real teaching is normal; do not penalise the silence.',
  'Waiting a few minutes for children to join, or chatting to build rapport, is fine when the rest of the class is purposeful.',
  'A video is good teaching only when the teacher pauses it to explain, ask questions and discuss. Playing a video instead of teaching is weak.',
  'Feedback such as a bare "no" or an automatic "excellent move" without explaining why is weak feedback.',
  'The best classes give every child several turns, check understanding, explain why wrong answers fail, and end with a recap or homework.',
  'A class that only runs puzzles or games without teaching a concept is weak even if the children are busy.',
  'A class can still be Good with one or two minor issues, such as a few minutes of waiting or a rude word from a child that the teacher lets pass.',
  'Positive signs: a child is asked to explain the idea back, quick checks such as a thumbs-up, new children are welcomed, and the teacher protects children\'s privacy (for example stops a child sharing a phone number).',
];

// What each rating looked like in the reviewer-labelled examples (no names, no quotes).
export const REFERENCE_PROFILES = {
  Excellent:
    'Every child gets several turns (hands raised, answers given one at a time), the concept is explained and ' +
    'checked for understanding, wrong moves are explained, videos are paused for questions and discussion, ' +
    'misbehaviour is handled kindly, and the class ends with homework or a recap. Rapport-building at the start is fine.',
  Good:
    'Interactive puzzles with turns and hints, a real topic taught (sometimes with a video), a recap or homework; ' +
    'minor issues such as waiting at the start, a stretch of silent independent games at the end, or a small lapse left unaddressed.',
  Average:
    'Some teaching and some interaction, but uneven: a topic is covered without checking understanding, feedback is ' +
    'often short, some children get few turns, or the lesson lacks a clear wrap-up.',
  Poor:
    'Either shallow teaching (no new concept, a long video played instead of teaching, answers met with a bare "no" ' +
    'or automatic praise, then a long tournament) or teacher-side problems (wrong device, repeated "can you hear me", ' +
    'stepping away for calls, asking children for links, swearing, money prizes, long personal conversations).',
};

export const CRITERIA = [
  {
    key: 'concept_teaching',
    label: 'Concept teaching',
    weight: 0.25,
    description:
      'Teaches a clear topic: introduces it, explains the idea with examples and shows why it works. ' +
      'A video only counts when the teacher pauses it to explain and question.',
  },
  {
    key: 'guided_practice',
    label: 'Guided practice and participation',
    weight: 0.25,
    description:
      'Children practise actively with the teacher: questions or puzzles where every child gets turns, ' +
      'hints when stuck, and quieter children are drawn in.',
  },
  {
    key: 'feedback',
    label: 'Quality of feedback',
    weight: 0.2,
    description:
      'Answers are followed by an explanation of why they are right or wrong, with corrections that help the child understand.',
  },
  {
    key: 'engagement',
    label: 'Engagement and rapport',
    weight: 0.15,
    description:
      'Warm, patient and encouraging; welcomes children, keeps energy up and manages off-task behaviour kindly but firmly.',
  },
  {
    key: 'structure',
    label: 'Lesson structure',
    weight: 0.15,
    description:
      'Clear flow with purpose: warm-up or recap, topic, practice, and a wrap-up with summary or homework.',
  },
];

// Each criterion is scored on this scale by the model.
export const CRITERION_SCALE = { min: 1, max: 5 };

// Anchored to the reviewer ratings in REFERENCE_PROFILES, so a criterion that looks
// like the Excellent examples gets a 5, like the Good examples a 4, and so on.
export const SCALE_GUIDE = {
  1: 'Very poor: absent or harmful to learning',
  2: 'Weak: like the Poor examples (shallow, bare feedback, little real teaching)',
  3: 'Average: present but uneven, with clear gaps',
  4: 'Good: like the Good examples; solid with minor issues',
  5: 'Excellent: like the Excellent examples; strong and consistent',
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

// Gates: teacher-side quality issues that cap the label however good the teaching is.
// The model reports whether each one happened (with evidence); code applies the cap.
export const GATES = [
  {
    key: 'teacher_conduct',
    label: 'Teacher conduct',
    description:
      'The teacher uses inappropriate language, belittles a child, offers money or gifts as prizes, ' +
      'or holds long personal side conversations during class time.',
    maxLabel: 'Poor',
  },
  {
    key: 'teacher_away',
    label: 'Teacher stepped away',
    description:
      'The teacher leaves or is unreachable while the class is running (for example, takes a call), ' +
      'or leaves before the end without wrapping up.',
    maxLabel: 'Poor',
  },
  {
    key: 'technical_problems',
    label: 'Teacher-side technical problems',
    description:
      'Repeated problems on the teacher side that disrupt teaching: children often cannot hear the teacher ' +
      'or see the board, or the teacher is on the wrong device or account. Brief one-off glitches do not count, ' +
      "and neither do problems caused by a child's device, microphone or connection (for example echo from a " +
      'child joining on two devices).',
    maxLabel: 'Average',
  },
  {
    key: 'unprepared',
    label: 'Teacher unprepared',
    description:
      'The teacher is clearly unprepared: unsure what was taught before, re-teaches a topic the children say ' +
      'they already covered, or has to ask the children for links or materials.',
    maxLabel: 'Average',
  },
];

// Two or more gates together indicate a class with known quality issues.
export const MULTIPLE_GATES_MAX_LABEL = 'Poor';

// Long recordings are analysed in parts of about this length, so problems later in
// the class count as much as the opening. Parts are kept roughly equal in length.
export const PART_TARGET_SECONDS = 15 * 60;

// Below this share of observable criteria, the result is too thin to score.
export const MIN_COVERAGE = 0.4;
