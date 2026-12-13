// Fixed app settings. These used to come from GET /api/config.
// Keep them in step with the server, which still enforces its own copies:
//   ACCEPTED_EXTENSIONS  <->  server/src/middleware/upload.js
//   MAX_UPLOAD_MB        <->  MAX_UPLOAD_MB in the server's .env (default 1000)
//   RUBRIC               <->  CRITERIA and CRITERION_SCALE in server/src/config/rubric.config.js

export const ACCEPTED_EXTENSIONS = ['.mp4', '.mov', '.mkv', '.webm', '.mp3', '.m4a', '.wav'];

export const MAX_UPLOAD_MB = 1000;

export const RUBRIC = {
  scale: { min: 1, max: 5 },
  criteria: [
    { key: 'concept_teaching', label: 'Concept teaching' },
    { key: 'guided_practice', label: 'Guided practice and participation' },
    { key: 'feedback', label: 'Quality of feedback' },
    { key: 'engagement', label: 'Engagement and rapport' },
    { key: 'structure', label: 'Lesson structure' },
  ],
};
