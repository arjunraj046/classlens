import { getDbStatus } from '../config/db.js';

export function getHealth(req, res) {
  res.json({ status: 'ok', db: getDbStatus() });
}
