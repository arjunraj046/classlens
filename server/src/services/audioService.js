// Extracts audio from an uploaded video with ffmpeg.
// Temp files live in os.tmpdir() (/tmp in Docker); the caller deletes them in a finally block.
//
// PLACEHOLDER: implemented in a later step.
//
// Expected contract (used by analyzeController):
//   extractAudio(inputPath) -> Promise<{ path: string, durationSeconds: number }>

export async function extractAudio(/* inputPath */) {
  throw new Error('audioService.extractAudio is not implemented yet');
}
