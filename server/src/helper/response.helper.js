// Every JSON response goes through these two helpers, so all endpoints answer the same way:
//   success -> the data itself (or an empty body for 204)
//   error   -> { "error": "message" }
// The analysis endpoint streams NDJSON instead; see controller/analysis.controller.js.

export function responseSuccess(res, data, status = 200) {
  if (data === undefined) return res.status(status).end();
  return res.status(status).json(data);
}

export function responseError(res, status, message) {
  return res.status(status).json({ error: message });
}
