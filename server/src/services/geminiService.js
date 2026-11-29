// Sends extracted audio to Gemini and returns per-criterion ratings with evidence.
// Never log prompts, responses or transcripts.
//
// PLACEHOLDER: implemented in a later step.
//
// Expected contract (used by analyzeController):
//   analyseAudio(audioPath, { signal }) -> Promise<analysis>  (input for scoringService.calculateScore)
//   Pass `signal` to the Gemini request (abortSignal) so it stops if the client disconnects.
//   When Gemini rate-limits (HTTP 429), throw an error with err.status = 429 so the
//   client shows "AI service is busy".

export async function analyseAudio(/* audioPath */) {
  throw new Error('geminiService.analyseAudio is not implemented yet');
}
