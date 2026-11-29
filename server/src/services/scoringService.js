// Turns per-criterion ratings into a final score and label.
// The final score is always calculated here, in code, never by the model.
//
// PLACEHOLDER: implemented in a later step.
//
// Expected contract (used by analyzeController and the client's result view):
//   calculateScore(analysis) -> {
//     label: 'Poor' | 'Average' | 'Good' | 'Excellent',
//     score: number,
//     scoreOutOf100: number,          // 0-100
//     coverage: number,               // 0-1, share of criteria that could be observed
//     gatesTriggered: string[],       // human-readable reasons the label was capped
//     summary: string,
//     strengths: string[],
//     improvements: string[],
//     criteria: [{
//       key, status: 'observed' | 'not_observed', score: number | null, rationale,
//       evidence: [{ timestamp: 'mm:ss', observation }]
//     }]
//   }

export function calculateScore(/* analysis */) {
  throw new Error('scoringService.calculateScore is not implemented yet');
}
