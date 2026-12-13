// All calls to the ClassLens API.
// login() exchanges the password for a JWT. The token lives only in React state,
// is passed in by the caller and is sent as "Authorization: Bearer <token>".

export class ApiError extends Error {
  constructor(status, message) {
    super(message || `Request failed (${status})`);
    this.status = status;
    this.serverMessage = message || null;
  }
}

function authHeaders(token) {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function readErrorMessage(res) {
  try {
    const body = await res.json();
    return body.error || null;
  } catch {
    return null;
  }
}

async function request(path, token, options = {}) {
  let res;
  try {
    res = await fetch(path, { ...options, headers: { ...authHeaders(token), ...options.headers } });
  } catch {
    throw new ApiError(0, null);
  }
  if (!res.ok) throw new ApiError(res.status, await readErrorMessage(res));
  return res;
}

/** Resolves with a JWT; rejects with ApiError 401 (wrong password) or 429 (too many tries). */
export async function login(password) {
  const res = await request('/api/auth/login', null, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const { token } = await res.json();
  return token;
}

/** filters: { search, label, from, to } — empty values are ignored. */
export async function getAssessments(token, filters = {}) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  const query = params.toString();
  const res = await request(`/api/assessments${query ? `?${query}` : ''}`, token);
  return res.json();
}

export async function getErrorLog(token) {
  const res = await request('/api/logs', token);
  return res.json();
}

export async function getAssessment(id, token) {
  const res = await request(`/api/assessments/${encodeURIComponent(id)}`, token);
  return res.json();
}

/**
 * Uploads a recording and follows the server's progress stream.
 * Uses XMLHttpRequest because fetch can't report upload progress.
 *
 * onUploadProgress(fraction 0-1) is called while uploading (real bytes sent).
 * onStage('extracting' | 'analysing' | 'scoring') is called as the server reports each stage.
 * Aborting `signal` cancels the request; the server then stops processing.
 * Resolves with the result, or rejects with an ApiError (err.aborted = true if cancelled).
 */
export function uploadForAssessment(file, token, { classTitle, classId, onUploadProgress, onStage, signal }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let readUpTo = 0;
    let result = null;
    let streamError = null;

    function handleLine(line) {
      if (!line.trim()) return;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        return;
      }
      if (event.stage) onStage(event.stage, event.detail);
      else if (event.type === 'result') result = event.result;
      else if (event.type === 'error') streamError = new ApiError(event.status, event.error);
    }

    // The response is newline-delimited JSON; handle each complete line as it arrives.
    function readNewLines(isFinal) {
      const text = xhr.responseText;
      let newline;
      while ((newline = text.indexOf('\n', readUpTo)) !== -1) {
        handleLine(text.slice(readUpTo, newline));
        readUpTo = newline + 1;
      }
      if (isFinal && readUpTo < text.length) {
        handleLine(text.slice(readUpTo));
        readUpTo = text.length;
      }
    }

    xhr.open('POST', '/api/analyze');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onUploadProgress(e.loaded / e.total);
    };
    xhr.upload.onload = () => onUploadProgress(1);

    xhr.onprogress = () => {
      if (xhr.status === 200) readNewLines(false);
    };

    xhr.onload = () => {
      if (xhr.status !== 200) {
        let message = null;
        try {
          message = JSON.parse(xhr.responseText).error;
        } catch {
          // not JSON
        }
        reject(new ApiError(xhr.status, message));
        return;
      }
      readNewLines(true);
      if (streamError) reject(streamError);
      else if (result) resolve(result);
      else reject(new ApiError(500, null));
    };

    xhr.onerror = () => reject(new ApiError(0, null));

    xhr.onabort = () => {
      const err = new ApiError(0, 'Cancelled');
      err.aborted = true;
      reject(err);
    };
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });

    // Text fields go before the file so the server has them as soon as the upload starts.
    const form = new FormData();
    if (classTitle) form.append('classTitle', classTitle);
    if (classId) form.append('classId', classId);
    form.append('file', file);
    xhr.send(form);
  });
}
