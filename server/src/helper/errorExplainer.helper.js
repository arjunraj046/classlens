// Turns a recorded analysis error into a plain-language explanation for the
// Error log page: what happened, the likely cause, and what to do.
// Rule-based (no AI), so the same error always gets the same explanation and
// old records are explained too.

const RULES = [
  {
    test: (e) => /not implemented yet/i.test(e.message),
    title: 'Analysis was not available yet',
    what: 'The upload worked, but the audio-analysis step had not been built when this happened.',
    cause: 'This entry is from before the analysis pipeline was implemented (29 Nov 2026).',
    action: 'Nothing to fix now. Upload the recording again to get an assessment.',
  },
  {
    test: (e) => e.status === 429 || e.errorName === 'GeminiBusyError' || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(e.message),
    title: 'AI service busy or quota reached',
    what:
      'Google Gemini refused the request because too many requests were made, or its servers were overloaded. ' +
      'ClassLens already retried for about a minute (the last tries on the fallback model) before giving up.',
    cause:
      'The API key has limits on requests per minute, requests per day and tokens per minute (lower on the free tier, ' +
      'and shared with any other app using the same key). A long class needs one request per 15-minute part plus one ' +
      'to rate the whole class. A 503 means Google itself was overloaded.',
    action:
      'Wait a minute and upload again. If this happens often, check the limits in Google AI Studio, avoid running ' +
      'several assessments at once, or move to a paid-tier key.',
  },
  {
    test: (e) => /API key|API_KEY_INVALID|PERMISSION_DENIED|UNAUTHENTICATED|\b40[13]\b/i.test(e.message),
    title: 'AI key problem',
    what: 'Google Gemini rejected the API key.',
    cause: 'The GEMINI_API_KEY on the server is invalid, expired, revoked, or not allowed to use this model.',
    action: 'Create a new key in Google AI Studio, put it in the server .env file, and restart the app.',
  },
  {
    test: (e) => /models\/.*not found|is not found for API version|NOT_FOUND|not supported for generateContent/i.test(e.message),
    title: 'AI model not available',
    what: 'The configured Gemini model could not be used.',
    cause: 'GEMINI_MODEL in the server .env is misspelled, retired, or not available to this API key.',
    action: 'Set GEMINI_MODEL to a model your key can use (for example one listed in Google AI Studio) and restart.',
  },
  {
    test: (e) => /no audio stream/i.test(e.message),
    title: 'Recording has no audio',
    what: 'The file contains video but no sound track, so there was nothing to analyse.',
    cause: 'The recording was made without audio (for example a screen recording with sound turned off), or the audio was removed when the file was exported.',
    action: 'Re-export or re-download the recording with audio included (in Zoom, use the cloud or local recording with audio enabled) and upload again.',
  },
  {
    test: (e) => /Could not read the recording/i.test(e.message),
    title: 'File could not be read',
    what: 'The server could not open the uploaded file as a video or audio recording.',
    cause: 'The file is damaged, only partly downloaded, uses an unusual format, or is not a media file despite its extension.',
    action: 'Download the recording again, check that it plays on your computer, and upload it as MP4 if possible.',
  },
  {
    test: (e) => /Extracted audio is empty/i.test(e.message),
    title: 'Audio track is empty',
    what: 'The recording has an audio track, but it contains no usable sound.',
    cause: 'The microphone was muted or disconnected during recording, or the export produced a silent track.',
    action: 'Play the recording to confirm you can hear the class, then upload a version with sound.',
  },
  {
    test: (e) => /criteria could be observed/i.test(e.message),
    title: 'Too little could be heard',
    what: 'The AI could not judge enough of the rubric from what was audible, so no fair score could be given.',
    cause: 'The audio is very quiet, muffled or noisy; the teacher is hard to hear; or the recording is very short or mostly not a lesson.',
    action: 'Check the recording plays clearly. Use the original recording rather than a re-recorded copy, and make sure it covers the actual lesson.',
  },
  {
    test: (e) => /empty response/i.test(e.message),
    title: 'AI returned no answer',
    what: 'Google Gemini finished the request but returned no assessment.',
    cause:
      'Usually a temporary model problem. The reason in the technical details tells more: SAFETY means the model ' +
      'declined to answer, MAX_TOKENS means the answer was cut off.',
    action: 'Upload again. If it keeps happening for the same recording, try a different GEMINI_MODEL.',
  },
  {
    test: (e) => /invalid JSON|did not match the expected format/i.test(e.message),
    title: 'AI answer was malformed',
    what: 'Google Gemini answered, but not in the structured format the app needs, so it could not be scored safely.',
    cause: 'An occasional model glitch. Lighter models do this more often.',
    action: 'Upload again. If it happens repeatedly, switch GEMINI_MODEL to a stronger model.',
  },
  {
    test: (e) => /took too long to process|could not process the audio file/i.test(e.message),
    title: 'AI could not process the audio file',
    what: 'The audio was uploaded to Google Gemini, but Google failed to prepare it for analysis.',
    cause: 'A temporary problem on Google’s side, or an unusual audio format.',
    action: 'Upload again in a few minutes.',
  },
  {
    test: (e) => /fetch failed|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|network/i.test(e.message),
    title: 'Network problem reaching the AI',
    what: 'The server could not reach Google Gemini.',
    cause: 'A temporary internet problem on the server, or Google was briefly unreachable.',
    action: 'Upload again. If it persists, check the server’s internet connection.',
  },
  {
    test: (e) => /ffmpeg|ffprobe/i.test(e.message) && /not installed|not on PATH/i.test(e.message),
    title: 'Server is missing ffmpeg',
    what: 'The audio could not be extracted because the ffmpeg tool is missing on the server.',
    cause: 'The app is running outside the Docker image without ffmpeg installed.',
    action: 'Run the app with Docker (ffmpeg is included) or install ffmpeg on the server.',
  },
  {
    test: (e) => /ffmpeg exited/i.test(e.message),
    title: 'Audio extraction failed',
    what: 'ffmpeg could not convert the recording’s audio.',
    cause: 'The audio track uses an unusual codec or is damaged part-way through.',
    action: 'Re-export the recording as a standard MP4 (H.264 video, AAC audio) and upload again.',
  },
];

const FALLBACK = {
  title: 'Unexpected error',
  what: 'Something went wrong that the app does not have a specific explanation for.',
  cause: 'See the technical details below.',
  action: 'Upload again. If it repeats, share the technical details with the developer.',
};

export function explainError(entry) {
  const rule = RULES.find((r) => r.test({ ...entry, message: entry.message ?? '' })) ?? FALLBACK;
  return { title: rule.title, what: rule.what, cause: rule.cause, action: rule.action };
}
