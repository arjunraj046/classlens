import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_MB } from '../settings.js';
import { formatExtensions } from './format.js';

/** Turns an ApiError into a clear message for the user. */
export function describeError(err) {
  switch (err?.status) {
    case 401:
      return 'Your session has expired. Please enter the password again.';
    case 413:
      return `This file is too large. The maximum upload size is ${MAX_UPLOAD_MB} MB.`;
    case 415:
      return `This file type isn't supported. Please upload one of: ${formatExtensions(ACCEPTED_EXTENSIONS)}.`;
    case 429:
      // Either the AI is rate-limited or too many wrong passwords; the server says which.
      return err.serverMessage || 'The AI service is busy right now. Please wait a minute and try again.';
    case 0:
      return 'Could not reach the server. Check your internet connection and try again.';
    case 503:
      return err.serverMessage || 'This feature is unavailable right now.';
    default:
      return err?.serverMessage || 'Something went wrong. Please try again.';
  }
}
