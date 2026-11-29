// Inserts one clearly-labelled SAMPLE assessment so the result and history
// screens can be checked before real analysis is wired up.
//
//   Docker:  docker compose exec classlens node scripts/insertSampleAssessment.js
//   Local:   cd server && node scripts/insertSampleAssessment.js
//
// Contains no real class data. Expires after 30 days like any other record.

import { connectDb, disconnectDb, isDbConnected } from '../src/config/db.js';
import { saveAssessment } from '../src/services/assessmentService.js';

const sample = {
  label: 'Good',
  score: 3.7,
  scoreOutOf100: 74,
  coverage: 0.8,
  gatesTriggered: ['SAMPLE: Fewer than half of the children spoke during the class.'],
  summary:
    'SAMPLE DATA. A well-structured lesson with clear explanations and a warm tone. ' +
    'Participation dropped in the second half, and a few children were not invited to answer.',
  strengths: [
    'Clear, age-appropriate explanations with concrete examples.',
    'Warm, encouraging tone; mistakes were corrected kindly.',
    'Lesson had a clear opening, activity and recap.',
  ],
  improvements: [
    'Invite quieter children by name to keep everyone involved.',
    'Shorten the long explanation around the middle of the class.',
  ],
  criteria: [
    {
      key: 'engagement',
      status: 'observed',
      score: 3,
      rationale: 'Children answered readily at first, but participation fell off after the halfway point.',
      evidence: [
        { timestamp: '02:15', observation: 'Several children answered the warm-up question at once.' },
        { timestamp: '24:40', observation: 'Teacher asked a question and waited; no child responded.' },
      ],
    },
    {
      key: 'concept_teaching',
      status: 'observed',
      score: 5,
      rationale: 'Concepts were explained in simple steps with everyday examples.',
      evidence: [{ timestamp: '08:03', observation: 'Used a pizza example to explain fractions.' }],
    },
    {
      key: 'guided_practice',
      status: 'observed',
      score: 4,
      rationale: 'Frequent questions and feedback, though mostly to the same few children.',
      evidence: [{ timestamp: '12:30', observation: 'Praised a correct answer and asked a follow-up.' }],
    },
    {
      key: 'structure',
      status: 'observed',
      score: 3,
      rationale: 'Good start and finish; the middle section ran long.',
      evidence: [],
    },
    {
      key: 'feedback',
      status: 'not_observed',
      score: null,
      rationale: 'Audio quality in this segment was too low to judge tone reliably.',
      evidence: [],
    },
  ],
  durationSeconds: 2712,
  model: 'sample',
};

await connectDb();
if (!isDbConnected()) {
  console.error('Database is not connected; nothing inserted.');
  process.exit(1);
}
const id = await saveAssessment(sample);
await disconnectDb();

if (!id) {
  console.error('Sample assessment could not be saved.');
  process.exit(1);
}
console.log(`Inserted sample assessment: ${id}`);
console.log(`Open /assessment/${id}`);
