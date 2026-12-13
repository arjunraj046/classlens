import { responseSuccess } from '../helper/response.helper.js';

// GET /api/v1/auth/check: lets the password screen verify a password.
// middleware/token.js has already answered 401 or 429 if the password is wrong.
export function checkAuth(req, res) {
  responseSuccess(res, undefined, 204);
}
