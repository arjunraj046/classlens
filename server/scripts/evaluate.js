// Evaluates ClassLens against human labels.
//
// Reads samples/labels.csv (columns: filename,label), runs the pipeline on each
// listed file in samples/, compares the predicted label with the human label,
// prints a report and writes results/eval.json. Nothing is saved to the database.
//
//   Docker: docker compose run --rm evaluate   (mounts ./samples and ./results)
//   Local:  cd server && node scripts/evaluate.js
//
// Optional env vars: SAMPLES_DIR, RESULTS_DIR (default: <project>/samples, <project>/results).

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runPipeline } from '../src/helper/pipeline.helper.js';
import { CONFIG } from '../src/config/config.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SAMPLES_DIR = path.resolve(process.env.SAMPLES_DIR || path.join(projectRoot, 'samples'));
const RESULTS_DIR = path.resolve(process.env.RESULTS_DIR || path.join(projectRoot, 'results'));
const DELAY_BETWEEN_FILES_MS = 10_000;

// Ordered worst to best, so "within one level" is a difference of at most 1.
const LEVELS = ['Poor', 'Average', 'Good', 'Excellent'];

// Human labels in the CSV -> app labels.
const HUMAN_LABEL_MAP = {
  excellent: 'Excellent',
  good: 'Good',
  average: 'Average',
  weak: 'Poor',
  'known quality issues': 'Poor',
};

// ---------- CSV ----------

/** Minimal CSV parser: handles quoted fields (with commas and "" escapes) and CRLF. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((cell) => cell.trim() !== ''));
}

async function readLabels() {
  const csvPath = path.join(SAMPLES_DIR, 'labels.csv');
  if (!(await fileExists(csvPath))) {
    throw new Error(`${csvPath} not found. Put labels.csv (filename,label) and the recordings in samples/.`);
  }
  const text = (await fs.readFile(csvPath, 'utf8')).replace(/^﻿/, '');
  const [header, ...rows] = parseCsv(text);

  const columns = header.map((h) => h.trim().toLowerCase());
  const fileCol = columns.indexOf('filename');
  const labelCol = columns.indexOf('label');
  if (fileCol === -1 || labelCol === -1) {
    throw new Error('labels.csv must have a header row with "filename" and "label" columns');
  }

  return rows.map((row, i) => {
    const filename = (row[fileCol] ?? '').trim();
    const rawLabel = (row[labelCol] ?? '').trim();
    const humanLabel = HUMAN_LABEL_MAP[rawLabel.toLowerCase()];
    if (!filename) throw new Error(`labels.csv line ${i + 2}: missing filename`);
    if (!humanLabel) {
      throw new Error(
        `labels.csv line ${i + 2}: unknown label "${rawLabel}" ` +
          '(expected Excellent, Good, Average, Weak or Known quality issues)',
      );
    }
    return { filename, rawLabel, humanLabel };
  });
}

// ---------- Helpers ----------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fileExists(p) {
  try {
    return (await fs.stat(p)).isFile();
  } catch {
    return false;
  }
}

function percent(part, total) {
  return total ? Math.round((part / total) * 1000) / 10 : null;
}

function pad(value, width) {
  const text = String(value ?? '');
  return text.length >= width ? text.slice(0, width - 1) + '…' : text.padEnd(width);
}

function criteriaScores(result) {
  return Object.fromEntries(
    (result.criteria ?? []).map((c) => [
      c.key,
      c.status === 'not_observed' || typeof c.score !== 'number' ? null : c.score,
    ]),
  );
}

// ---------- Main ----------

async function main() {
  const labels = await readLabels();
  console.log(`ClassLens evaluation: ${labels.length} labelled file(s) in ${SAMPLES_DIR}`);
  console.log(`Model: ${CONFIG.GEMINI_MODEL}. Waiting ${DELAY_BETWEEN_FILES_MS / 1000}s between files.\n`);

  const results = [];

  for (const [index, { filename, rawLabel, humanLabel }] of labels.entries()) {
    if (index > 0) await sleep(DELAY_BETWEEN_FILES_MS);

    const entry = { filename, humanLabelRaw: rawLabel, humanLabel };
    const filePath = path.join(SAMPLES_DIR, filename);
    const started = Date.now();
    process.stdout.write(`[${index + 1}/${labels.length}] ${filename} ... `);

    if (!(await fileExists(filePath))) {
      entry.error = 'File not found in samples/';
      console.log('SKIPPED (file not found)');
      results.push(entry);
      continue;
    }

    try {
      const result = await runPipeline(filePath);
      const diff = LEVELS.indexOf(result.label) - LEVELS.indexOf(humanLabel);
      Object.assign(entry, {
        predictedLabel: result.label,
        scoreOutOf100: result.scoreOutOf100,
        score: result.score,
        coverage: result.coverage,
        gatesTriggered: result.gatesTriggered ?? [],
        criteria: criteriaScores(result),
        levelDifference: diff,
        exact: diff === 0,
        withinOne: Math.abs(diff) <= 1,
        durationSeconds: result.durationSeconds,
        model: result.model,
        // Per-part scores and gates, for tuning bands and weights without re-running Gemini.
        partScores: result.partScores,
      });
      console.log(`${result.label} (human: ${humanLabel})`);
    } catch (err) {
      entry.error = `${err.name}: ${err.message}`;
      console.log(`FAILED (${entry.error})`);
    }

    entry.processingSeconds = Math.round((Date.now() - started) / 100) / 10;
    results.push(entry);
  }

  const summary = summarise(results);
  printReport(results, summary);

  await fs.mkdir(RESULTS_DIR, { recursive: true });
  const outPath = path.join(RESULTS_DIR, 'eval.json');
  await fs.writeFile(
    outPath,
    `${JSON.stringify({ createdAt: new Date().toISOString(), model: CONFIG.GEMINI_MODEL, summary, results }, null, 2)}\n`,
  );
  console.log(`\nSaved ${outPath}`);
}

function summarise(results) {
  const scored = results.filter((r) => r.predictedLabel);
  const exact = scored.filter((r) => r.exact).length;
  const withinOne = scored.filter((r) => r.withinOne).length;

  // confusion[human][predicted] = count
  const confusion = Object.fromEntries(
    LEVELS.map((human) => [human, Object.fromEntries(LEVELS.map((p) => [p, 0]))]),
  );
  for (const r of scored) confusion[r.humanLabel][r.predictedLabel] += 1;

  return {
    total: results.length,
    scored: scored.length,
    failed: results.length - scored.length,
    exactAgreement: { count: exact, percent: percent(exact, scored.length) },
    withinOneLevel: { count: withinOne, percent: percent(withinOne, scored.length) },
    confusion,
  };
}

function printReport(results, summary) {
  const criterionKeys = [...new Set(results.flatMap((r) => Object.keys(r.criteria ?? {})))];

  console.log('\nResults');
  const header = [pad('File', 28), pad('Human', 10), pad('Predicted', 10), pad('Score', 6), pad('Match', 7)]
    .concat(criterionKeys.map((k) => pad(k, 12)))
    .join(' ');
  console.log(header);
  console.log('-'.repeat(header.length));

  for (const r of results) {
    if (!r.predictedLabel) {
      console.log(`${pad(r.filename, 28)} ${pad(r.humanLabel, 10)} ERROR: ${r.error}`);
      continue;
    }
    const match = r.exact ? 'exact' : r.withinOne ? '±1' : 'miss';
    const cells = [
      pad(r.filename, 28),
      pad(r.humanLabel, 10),
      pad(r.predictedLabel, 10),
      pad(Math.round(r.scoreOutOf100), 6),
      pad(match, 7),
    ].concat(criterionKeys.map((k) => pad(r.criteria[k] ?? '—', 12)));
    console.log(cells.join(' '));
  }

  const fmt = ({ count, percent: pct }) =>
    `${count}/${summary.scored}${pct === null ? '' : ` (${pct}%)`}`;
  console.log('\nSummary');
  console.log(`  Files:                  ${summary.total} (${summary.scored} scored, ${summary.failed} failed/skipped)`);
  console.log(`  Exact agreement:        ${fmt(summary.exactAgreement)}`);
  console.log(`  Within one level:       ${fmt(summary.withinOneLevel)}`);

  if (summary.scored > 0) {
    console.log('\nConfusion matrix (rows = human, columns = predicted)');
    console.log(`  ${pad('', 10)}${LEVELS.map((l) => pad(l, 10)).join('')}`);
    for (const human of LEVELS) {
      console.log(`  ${pad(human, 10)}${LEVELS.map((p) => pad(summary.confusion[human][p], 10)).join('')}`);
    }
  }
}

main().catch((err) => {
  console.error(`Evaluation failed: ${err.message}`);
  process.exit(1);
});
