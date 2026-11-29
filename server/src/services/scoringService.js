import { CRITERIA, CRITERION_SCALE, GATES, LABELS, MIN_COVERAGE, RATING_BANDS } from '../config/rubric.js';

// Turns the model's per-criterion ratings into the final result.
// Deterministic: the same ratings always give the same score and label.
//
//   1. Weighted average of the OBSERVED criteria (weights re-normalised over them).
//   2. Scale the 1-5 average to 0-100.
//   3. Map to a label using RATING_BANDS.
//   4. Apply gates: each triggered gate caps the label at its maxLabel.
//   Coverage = share of rubric criteria that could be observed.

function userError(message, userMessage) {
  const err = new Error(message);
  err.userMessage = userMessage;
  return err;
}

function labelForScore(scoreOutOf100) {
  return RATING_BANDS.find((band) => scoreOutOf100 >= band.minScore).rating;
}

function lowerLabel(a, b) {
  return LABELS[Math.min(LABELS.indexOf(a), LABELS.indexOf(b))];
}

function describeGate(gate, evidence) {
  const first = evidence?.[0];
  if (!first) return gate.label;
  return `${gate.label}${first.timestamp ? ` (${first.timestamp})` : ''}: ${first.observation}`;
}

export function calculateScore(analysis) {
  const byKey = new Map(analysis.criteria.map((c) => [c.key, c]));

  // One entry per rubric criterion, in rubric order. Missing ones count as not observed.
  const criteria = CRITERIA.map((rubric) => {
    const rated = byKey.get(rubric.key);
    const observed = Boolean(rated?.observed) && typeof rated?.score === 'number';
    return {
      key: rubric.key,
      weight: rubric.weight,
      status: observed ? 'observed' : 'not_observed',
      score: observed ? rated.score : null,
      rationale: rated?.rationale ?? '',
      evidence: rated?.evidence ?? [],
    };
  });

  const observed = criteria.filter((c) => c.status === 'observed');
  const coverage = observed.length / CRITERIA.length;
  if (observed.length === 0 || coverage < MIN_COVERAGE) {
    throw userError(
      `Only ${observed.length} of ${CRITERIA.length} criteria could be observed`,
      'Too little of the class could be heard to assess it fairly. Check that the recording has clear audio of the lesson.',
    );
  }

  const totalWeight = observed.reduce((sum, c) => sum + c.weight, 0);
  const score = observed.reduce((sum, c) => sum + c.score * c.weight, 0) / totalWeight;
  const { min, max } = CRITERION_SCALE;
  const scoreOutOf100 = Math.round(((score - min) / (max - min)) * 100);

  let label = labelForScore(scoreOutOf100);
  const gatesTriggered = [];
  for (const gate of GATES) {
    const reported = analysis.gates.find((g) => g.key === gate.key);
    if (reported?.triggered) {
      gatesTriggered.push(describeGate(gate, reported.evidence));
      label = lowerLabel(label, gate.maxLabel);
    }
  }

  return {
    label,
    score: Math.round(score * 100) / 100,
    scoreOutOf100,
    coverage: Math.round(coverage * 100) / 100,
    gatesTriggered,
    summary: analysis.summary,
    strengths: analysis.strengths,
    improvements: analysis.improvements,
    criteria: criteria.map(({ weight, ...rest }) => rest),
  };
}
