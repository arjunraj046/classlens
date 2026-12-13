import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import multer from 'multer';
import { CONFIG } from '../config/config.js';
import { responseError } from '../helper/response.helper.js';

// Accepted recording formats, checked by extension (browsers often send an
// empty or generic MIME type for .mkv and .mov).
export const ACCEPTED_EXTENSIONS = ['.mp4', '.mov', '.mkv', '.webm', '.mp3', '.m4a', '.wav'];

// Uploads go to the OS temp dir (/tmp in Docker) under a random name, so the
// original filename never touches disk. The controller deletes the file in a finally block.
const storage = multer.diskStorage({
  destination: os.tmpdir(),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `classlens-${crypto.randomUUID()}${ext}`);
  },
});

const multerUpload = multer({
  storage,
  limits: { fileSize: CONFIG.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ACCEPTED_EXTENSIONS.includes(ext)) return cb(null, true);
    const err = new Error('Unsupported file type');
    err.code = 'UNSUPPORTED_TYPE';
    cb(err);
  },
}).single('file');

// Wraps multer so upload problems become clear JSON errors with the right status.
export function uploadRecording(req, res, next) {
  multerUpload(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') {
      return responseError(res, 413, `File is too large. The maximum size is ${CONFIG.MAX_UPLOAD_MB} MB.`);
    }
    if (err?.code === 'UNSUPPORTED_TYPE') {
      return responseError(res, 415, `Unsupported file type. Accepted formats: ${ACCEPTED_EXTENSIONS.join(', ')}.`);
    }
    if (err) {
      return responseError(res, 400, 'The upload could not be processed.');
    }
    if (!req.file) {
      return responseError(res, 400, 'No file uploaded. Send the recording in the "file" field.');
    }
    next();
  });
}
