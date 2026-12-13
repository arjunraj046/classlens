# ClassLens

ClassLens assesses the quality of a recorded online children's class. Upload a recording and, a few
minutes later, get a rating of **Poor**, **Average**, **Good** or **Excellent**, a score out of 100, and
timestamped evidence for every part of the rating.

## Live demo

- **URL:** <https://classlens.mozhiai.duckdns.org>
- **Password:** `ArjunClassLens2026`

Upload a class recording, enter a class name (and optionally a class/batch ID), and click
**Assess class**. Once uploaded, a one-hour class takes about a minute to assess. Recordings are deleted
from the server as soon as the assessment finishes, and the audio sent to Google is not stored there.
The demo uses a free-tier Gemini key: busy errors are retried automatically (with a fallback model), but
if Google is overloaded for a long time you may still see "AI service is busy".

## What it does

- Accepts a class recording (MP4, MOV, MKV, WEBM, MP3, M4A or WAV; up to 1 GB by default), with a class
  name and an optional class/batch ID so assessments are easy to find later.
- Shows real progress while it works: upload percentage, then *Extracting audio*, *Analysing with AI*
  and *Scoring*.
- Produces a result with:
  - an overall label, a score out of 100 and a coverage percentage
  - a short summary, strengths and suggested improvements
  - one card per rubric criterion with a score (or *Not observed*), a rationale and timestamped evidence
  - a warning if a quality gate capped the rating
- Optionally keeps a history for 30 days (needs MongoDB), with search by class name or ID and filters
  by rating and date.
- Records failed assessments on an **Error log** page, kept for 30 days. Each entry opens to explain in
  plain language what happened, the likely cause and what to do, with the technical details.
- Lets you move between pages while an assessment runs, and cancel it. A cancelled or abandoned upload
  stops processing on the server.
- Requires a shared app password; login returns a short-lived JWT used for every request.

## Approach

```
recording ──► ffmpeg ──► audio only ──► Gemini ──► per-criterion ratings ──► scoring in code ──► result
 (deleted)              (deleted)               + rationale + evidence     (weights, gates,
                                                                             coverage, label)
```

### Audio-only analysis

The server uses ffmpeg to extract the audio track and sends only that audio to Gemini. The video is
deleted as soon as processing ends. See [Why audio only](#why-audio-only).

### Rubric from reviewer judgements

The rubric was derived from eight example classes that human reviewers had labelled (two each of
Excellent, Good, Weak and Known quality issues). Comparing them showed what reviewers actually reward:
every child getting turns, feedback that explains *why*, a concept that is really taught (a video only
counts when the teacher pauses it to discuss), and a clear structure. They also showed what does **not**
matter: quiet tournament play after teaching, or a few minutes of waiting at the start. Teacher-side
problems (conduct, stepping away, technical trouble, being unprepared) became gates. Only these lessons
are kept; the example recordings are not part of the project.

The rubric lives in one file, [server/src/config/static.config.js](server/src/config/static.config.js). The Gemini
prompt, the scoring code and the labels in the interface all read from it, so they can't drift apart.

### Deterministic scoring

The model never chooses the final label. Long classes are split into ~15-minute parts that Gemini
reviews in parallel, each with scores, rationales and timestamped evidence. A final text-only step then
rates each criterion for the **whole class** from all the part findings, so a warm-up or a quiet game
phase doesn't drag down the teaching score (classes move through phases). The 1–5 scale is anchored to
the reviewer-labelled examples: a criterion that looks like the Excellent examples gets a 5, like the
Good examples a 4. Code turns those ratings into the result:

1. Calculate a weighted average of the observed criteria. Weights are re-normalised over the criteria
   that were observed.
2. Scale that average to 0–100.
3. Map the score to a label using the bands in `static.config.js`.
4. Apply gates (below).

The same ratings always produce the same label, and the thresholds are easy to audit and adjust.

### Gates

Some problems should limit a rating however good the teaching was. Gates are rules checked after the
weighted score: teacher conduct and stepping away cap the label at Poor; repeated teacher-side technical
problems or being unprepared cap it at Average; two or more gates together cap it at Poor. The result
shows a warning explaining why, and the reasons are stored in `gatesTriggered`.

### Coverage

Not every criterion can be judged from every recording. Poor audio or a very short class may leave
some criteria *not observed*. These criteria are left out of the score instead of counting as zero.
**Coverage** is the share of rubric criteria that could actually be observed: it tells you how much
evidence the score rests on. Treat low-coverage results with caution.

## Why audio only

- **Children's faces never leave the server.** The video is only read by ffmpeg on our server and then
  deleted. Nothing visual is sent to Google.
- **Far fewer tokens.** Gemini tokenises audio at about 32 tokens per second. Video costs several times
  more because every sampled frame is tokenised as well as the soundtrack. Audio-only analysis is
  cheaper, faster and less likely to hit rate limits. An hour of audio is roughly 115k tokens.
- **The rubric is mostly audible.** Explanations, questions, feedback, participation, tone and pacing
  can all be heard.

## Privacy

| Data | How it is handled |
| --- | --- |
| Recording | Saved under a random name in the OS temp directory (`/tmp` in Docker) and deleted in a `finally` block when processing ends, on success or failure. Rejected uploads are removed by the upload handler. Never stored in the database or logged. |
| Extracted audio | Temp file, deleted in a `finally` block. Sent to the Gemini API for analysis. |
| Original filename | Not stored and not written to disk. Uploads are renamed to a random ID. Classes are identified by the name and ID the user types in (the form asks not to include children's names). |
| Transcripts | Not stored or logged. Evidence is a short observation plus a timestamp, not a quote. |
| Results | Saved to MongoDB only if it is configured: label, scores, summary, rationales and evidence notes. Deleted automatically after 30 days (TTL index). |
| Logs | Error names and messages only. No prompts, model responses, transcripts or filenames. |
| Error log | For each failed assessment: time, stage, error name and message (truncated), file size, model. No filename or content. Deleted after 30 days. |
| Secrets | Environment variables only. `.env` is excluded from git and from the Docker image. |
| Access | Shared password, sent once to `POST /api/auth/login` and compared in constant time. Login returns a JWT (12 h, HS256) that is kept only in the browser's memory and sent as `Authorization: Bearer`. 10 wrong passwords per IP in 15 minutes are blocked. |

Other measures:

- The container runs as a non-root user.
- MongoDB and the app port are bound to `127.0.0.1`; in production only nginx is exposed.
- In production, nginx streams uploads straight to the app (`proxy_request_buffering off`), so the
  reverse proxy never writes recordings to its own temp files.

> **Gemini data use.** Audio is processed by Google's Gemini API. Google's terms treat the free tier
> and paid tier differently: free-tier content may be used to improve Google's products. For real
> classes with children, use a paid-tier API key, and check Google's current terms.

## Architecture

```
client/  React + Vite, Tailwind CSS v4, React Router, lucide-react
server/  Node.js 20, Express (ES modules)
  src/server.js                entry point: Express app, routes, serves client/dist in production
  src/config/                  config.js (env validated with zod), static.config.js (rubric: criteria, weights, bands), db.config.js (optional MongoDB)
  src/routes/index.js          all API routes, mounted at /api
  src/controller/              analysis, assessment, auth, errorLog, health (<name>.controller.js)
  src/middleware/              token.js (verifies the JWT), upload.js (multer → /tmp),
                               fetchDB.js (DB reads), writeDB.js (DB writes)
  src/helper/                  audio (ffmpeg), gemini (@google/genai), scoring, pipeline, errorExplainer
                               (<name>.helper.js); response.helper.js; helper.js (shared small functions)
  src/model/                   assessment.model.js, errorLog.model.js (Mongoose, 30-day TTL)
  scripts/                     evaluate.js, insertSampleAssessment.js
Dockerfile                     stage 1 builds the client; stage 2 is node:20-slim + ffmpeg
docker-compose.yml             app (127.0.0.1:3001) + MongoDB (named volume) + evaluate profile
```

**Request flow.** The browser uploads with `XMLHttpRequest` to `POST /api/analyze`, which provides real
upload progress. The login token and the file size and type are checked first. The server then runs the
pipeline and streams progress back as newline-delimited JSON (`extracting` → `analysing` →
`scoring` → result). The result is saved if MongoDB is connected, and the temp files are deleted.

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | public | `{status, db: connected \| disabled \| error}` |
| `POST /api/auth/login` | public | `{password}` → `{token}` (JWT, 12 h); 401 wrong, 429 too many tries |
| `POST /api/analyze` | token | Upload (`file` field) and assess |
| `GET /api/assessments` | token | Latest 50 assessments; `?search=` (class name or ID), `label=`, `from=`/`to=` (YYYY-MM-DD). 503 without a database |
| `GET /api/assessments/:id` | token | One saved assessment |
| `GET /api/logs` | token | Latest 50 failed assessments, each with a plain-language explanation (503 without a database) |

MongoDB is optional. Without `MONGODB_URI`, or if the database is down, assessments still work; they
just aren't saved, and the History and Error log pages show that history is unavailable.

## Running with Docker

Requires Docker with Compose.

```bash
cp .env.example .env          # then set GEMINI_API_KEY and GEMINI_MODEL
docker compose up --build -d
```

Open <http://localhost:3001>. Check <http://localhost:3001/api/health>; it should return
`{"status":"ok","db":"connected"}`.

- Logs: `docker compose logs -f classlens`
- Stop: `docker compose down`. Saved assessments persist in the `mongo-data` volume.
  `docker compose down -v` also deletes them.
- Rebuild after changes: `docker compose up --build -d`

### Deploying next to another app (HTTPS on port 3001)

On a server where another app's nginx already owns ports 80 and 443, [docker-compose.server.yml](docker-compose.server.yml)
adds a small nginx container that serves ClassLens over HTTPS on port **3001**
([deploy/nginx/classlens.conf.template](deploy/nginx/classlens.conf.template)). The app and MongoDB
are not published on the host at all.

The certificate lives in the other app's Let's Encrypt volume (`mozhi_letsencrypt`). It is issued
once with that app's certbot image, using the HTTP challenge its nginx already serves on port 80:

```bash
docker run --rm -v mozhi_letsencrypt:/etc/letsencrypt -v mozhi_certbot-www:/var/www/certbot \
  certbot/certbot:v5.8.0 certonly --webroot -w /var/www/certbot \
  -d classlens.mozhiai.duckdns.org --non-interactive --agree-tos
```

After that, the other app's certbot renews it automatically, and the ClassLens proxy reloads twice a day
to pick up renewals. Add these lines to the server's `.env` so plain `docker compose` commands include the overlay:

```bash
COMPOSE_FILE=docker-compose.yml:docker-compose.server.yml
CLASSLENS_DOMAIN=classlens.mozhiai.duckdns.org
```

Allow TCP 3001 in the cloud firewall (on OCI: the subnet's security list) and in iptables. Then run
`docker compose up --build -d`.

### Local development (without Docker)

Requires Node.js 20+ and ffmpeg on your `PATH`.

```bash
docker compose up -d mongo                      # optional: database for history
cd server && npm ci && npm run dev              # API on http://localhost:3000
cd client && npm ci && npm run dev              # UI on http://localhost:5173 (proxies /api)
```

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `GEMINI_API_KEY` | yes | | Gemini API key (Google AI Studio). |
| `GEMINI_MODEL` | yes | | Gemini model name, e.g. `gemini-3.1-flash-lite`. Must accept audio input. |
| `GEMINI_FALLBACK_MODEL` | no | | Second model for the last retries when the main one reports high demand, e.g. `gemini-3.5-flash-lite`. |
| `PORT` | no | `3000` | Port the server listens on. Docker Compose pins it to 3000 inside the container. |
| `APP_PASSWORD` | yes | | The password users enter to open the app. The server won't start without it. |
| `JWT_SECRET` | yes | | Secret that signs login tokens; at least 32 random characters. |
| `MAX_UPLOAD_MB` | no | `1000` | Maximum upload size in MB. Keep the nginx `client_max_body_size` at least this large, and `MAX_UPLOAD_MB` in `client/src/settings.js` the same. |
| `MONGODB_URI` | no | | MongoDB connection string. Leave empty to run without history. Docker Compose sets it to its own `mongo` service. |

The server checks these at startup and exits with a clear message if a required one is missing.

## Evaluation

`server/scripts/evaluate.js` measures how often ClassLens agrees with human reviewers.

1. Put the recordings and a `labels.csv` in `samples/`:

   ```csv
   filename,label
   class-01.mp4,Excellent
   class-02.mp4,Weak
   class-03.mp4,Known quality issues
   ```

   Accepted labels: `Excellent`, `Good`, `Average`, `Weak` and `Known quality issues`. The last two
   count as **Poor**. Capitalisation doesn't matter.

2. Run it:

   ```bash
   docker compose run --rm evaluate
   ```

   This mounts `./samples` read-only and `./results`. To run outside Docker:
   `cd server && node scripts/evaluate.js`.

The script runs the same pipeline as the app and saves nothing to the database. It waits 10 seconds
between files to stay inside Gemini rate limits. It prints predicted vs. human label, score, per-criterion
scores, **exact agreement**, **agreement within one level** and a confusion matrix, and writes everything
to `results/eval.json`. Files listed in the CSV but missing from `samples/` are reported and skipped.

`samples/` and `results/` are ignored by git and Docker, so recordings are never committed or built
into the image.

On a Linux host, make `results/` writable by the container user once: `sudo chown 1000 results`.

## Limitations

- **Audio only.** ClassLens can't see slides, the whiteboard, gestures or whether children are watching.
  Participation through chat or raised hands is invisible to it.
- **Who is speaking.** The model infers teacher vs. child from voices. Overlapping speech, poor
  microphones and background noise reduce accuracy and coverage.
- **Model variability.** Scoring is deterministic for a given set of ratings, but the ratings themselves
  can vary between runs. A class near a band boundary may change label when re-assessed.
- **Long classes are analysed in ~15-minute parts** (three at a time) plus one whole-class rating
  request, so problems late in the class count.
- **Small validation set.** The rubric is based on eight labelled classes. Agreement figures from the evaluation script are only as good as the size
  and spread of the labelled samples.
- **Language.** The rubric and prompts are written in English. Other languages are untested.
- **Long recordings** are bounded by the upload limit and the model's input limits.
- **Small queue, no background jobs.** At most two assessments run at once (sized for a 2-core server);
  others wait their turn. Each one runs inside its upload request, so closing the tab cancels it.
  Busy and rate-limit errors from Gemini are retried for about a minute, the later tries on
  `GEMINI_FALLBACK_MODEL`; after that the user sees "AI service is busy".
- **Simple access control.** There is one shared password, with no user accounts or audit log. The
  login token is kept in memory, so you enter the password again after a page refresh or after 12 hours.
- **History** shows up to 50 matching assessments and keeps them for 30 days.
- **Not a replacement for human review.** Use ClassLens to prioritise and support reviewers, not to
  make decisions about teachers on its own.
