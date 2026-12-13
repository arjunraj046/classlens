# ClassLens

ClassLens is a web app that assesses the quality of a recorded online children's class and rates it
**Poor / Average / Good / Excellent**, with evidence for the rating.

How it works:
1. The user uploads a class recording.
2. The server extracts the audio with **ffmpeg** (`audio.helper.js`).
3. The audio is analysed by **Gemini**, which rates each rubric criterion and gives evidence (`gemini.helper.js`).
4. The final score and rating are **calculated in code** from those ratings (`scoring.helper.js`), never by the model.

## Structure

```
client/                 React + Vite (JavaScript), Tailwind CSS v4, React Router, lucide-react
server/
  src/server.js                Entry point: Express app, routes, static client in production, MongoDB in the background
  src/config/config.js         Validated environment variables (zod) - import `CONFIG` from here
  src/config/db.config.js      Optional MongoDB connection + status
  src/config/static.config.js  Fixed assessment settings (rubric): criteria, weights, gates, rating bands
  src/model/                   Mongoose models (<name>.model.js)
  src/controller/              Request handlers (<name>.controller.js), answer via helper/response.helper.js
  src/routes/                  routes.v1.js (mounted at /api/v1) -> assessment.routes.js; healthCheck.js (/api/health)
  src/middleware/              token.js (x-app-password; APP_PASSWORD is required), rateLimit.js, validator.js,
                               upload.js (multer), fetchDB.js (DB reads), writeDB.js (DB writes)
  src/helper/                  audio, gemini, scoring, pipeline, errorExplainer (<name>.helper.js),
                               response.helper.js (responseSuccess/responseError), helper.js (shared small functions)
Dockerfile              Multi-stage: build client, then node:20-slim + ffmpeg
docker-compose.yml      App on 127.0.0.1:3001 + MongoDB service (volume mongo-data, 127.0.0.1:27017 only)
docker-compose.server.yml  Production overlay: nginx proxy with HTTPS on :3001, cert from mozhi_letsencrypt volume
deploy/nginx/           nginx template for that proxy
```

Production: Oracle Cloud server (SSH alias `mozhi-server`), code in `~/classlens`, served at
https://classlens.mozhiai.duckdns.org:3001. The server also runs Mozhi (owns 80/443): never edit or
restart Mozhi's containers or files. Server `.env` sets COMPOSE_FILE so `docker compose` includes the overlay.
Update: copy code (excluding .env, node_modules, dist, samples, results) to `~/classlens`, then `docker compose up --build -d`.
TEMPORARY: port 3001 is blocked by the OCI security list, so ClassLens is also served at
https://classlens.mozhiai.duckdns.org through Mozhi's running nginx (deploy/nginx/classlens-via-mozhi.conf,
applied at runtime). This disappears when Mozhi's web container is recreated; re-apply with the commands in that file.

API (versioned routes are under `/api/v1`; password-protected routes use header `x-app-password`; APP_PASSWORD is required, there is no open mode):
- `GET /api/health` -> `{status, db: connected|disabled|error}` (public)
- No config endpoint: the client's fixed settings (accepted extensions, upload limit, criterion labels) are in
  `client/src/settings.js` and must match upload.js, MAX_UPLOAD_MB and static.config.js.
- `GET /api/v1/auth/check` -> 204 or 401 (used by the password screen)
- `POST /api/v1/analyze` (multipart field `file`): 401/413/415/400 as JSON, otherwise a 200 NDJSON stream:
  `{"stage":"extracting"|"analysing"|"scoring"}` lines, then `{"type":"result","result":{...,id}}`
  or `{"type":"error","status":429|500,"error":"..."}`. Contract for the helpers is in their file headers.
- `GET /api/v1/assessments` (latest 50; filters ?search= on classTitle/classId, label, from/to YYYY-MM-DD) and `GET /api/v1/assessments/:id`: 503 without DB.
- Upload form sends `classTitle` (required in UI) and `classId` with the file; stored on the assessment and on error records. Never derive them from the filename.
- `GET /api/v1/logs`: latest 50 failed assessments, each with a rule-based `explanation` (helper/errorExplainer.helper.js) (model `AnalysisError`, 30-day TTL), recorded by
  `recordAnalysisError` (middleware/writeDB.js) from analysis.controller.js. Never put filenames or content in these records.
- `/api/v1/analyze` aborts the pipeline when the client disconnects (signal passed to the helpers).
- Password guard: 10 wrong passwords per IP in 15 minutes -> 429 (`trust proxy` = 1).
- After a successful analysis, `saveAssessment(result)` (middleware/writeDB.js) stores it; it never throws and returns the id or null.
- Assessments expire after 30 days (TTL index on `createdAt`, created in `connectDb`).
- `server/scripts/insertSampleAssessment.js` inserts one SAMPLE record for testing the UI.

Pipeline: `runPipeline(path)` in `src/helper/pipeline.helper.js`: extract -> split into ~15 min parts ->
Gemini rates parts (3 in parallel, audio sent inline) -> Gemini rates the whole class from the part findings
(text only) -> label calculated in code. No saving. Used by `/api/v1/analyze` and by the evaluation script.
At most 2 assessments run at once (queue in pipeline.helper.js); ffmpeg runs at low priority.
Gemini 429/5xx are retried; later tries use `GEMINI_FALLBACK_MODEL` (server and local: gemini-3.5-flash-lite).
Server sizing: Oracle ARM, 2 cores, 12 GB, shared with Mozhi. docker-compose.yml sets cpus/mem limits,
log rotation and a 0.25 GB MongoDB cache for that reason.

## Evaluation

`server/scripts/evaluate.js` compares predictions with human labels in `samples/labels.csv`
(`filename,label`; Weak and Known quality issues count as Poor). It never saves to the DB,
waits 10 s between files, prints a report and writes `results/eval.json`.
Run in Docker with `docker compose run --rm evaluate` (mounts `./samples` read-only and `./results`).
`samples/` and `results/` are git- and docker-ignored; they may contain real recordings.

Client routes (side panel on desktop, tab row on mobile): `/` upload, `/assessment/:id` saved result,
`/history` and `/logs` (they show an "unavailable" message when the DB is off). The running assessment lives in `AssessmentJob.jsx`
(above the routes), so it survives page changes.
The password is kept only in React state; any 401 returns the user to the password screen.

- Development: run the server (`cd server && npm run dev`, port 3000) and client (`cd client && npm run dev`, port 5173). Vite proxies `/api` to `localhost:3000`.
- Production: Express serves `client/dist` and falls back to `index.html` for React routes.

## Rules

- **Privacy: never store or log recordings, audio or transcripts.** Not on disk beyond processing, not in MongoDB, not in logs or error messages. Do not log Gemini prompts or responses. Stored evidence is short notes with timestamps, not quotes.
- **Temp files go in the OS temp dir (`/tmp` in Docker) and are always deleted in a `finally` block**, including on errors.
- **Secrets come only from environment variables**, read through `src/config/config.js`. Never hard-code keys, never commit `.env`, never log env values.
- **MongoDB is optional.** The app must work fully when `MONGODB_URI` is unset or the database is down. Check `isDbConnected()` before saving and treat save failures as non-fatal.
- **Keep code simple and readable.** Plain JavaScript, ES modules, small functions, few dependencies. Prefer clarity over cleverness.
- Runtime is Node.js 20 (see Dockerfile). Check a package's `engines` field before adding or upgrading it.
