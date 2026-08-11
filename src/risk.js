/**
 * Cost-rate sensitivity helpers.
 *
 * A sensitivity envelope is an explicit what-if around the current calculated
 * plan. It does not mutate the estimate, alter pricing samples, or claim a
 * prediction; it simply makes a user-entered rate variance reviewable.
 */

import { estimateWorkload } from './calculator.js';
import { normalizeWorkload } from './state.js';

function amount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

function caseFor(id, label, baseTotal, multiplier, budget) {
  const total = amount(baseTotal) * multiplier;
  const budgetDelta = budget > 0 ? budget - total : null;
  return {
    id,
    label,
    multiplier,
    total,
    budgetDelta,
    overBudget: budget > 0 && total > budget,
  };
}

/**
 * Build low/base/high monthly cases from a bounded rate-variance assumption.
 * The base case always exactly matches `estimateWorkload(input).total`.
 */
export function buildRateSensitivity(input) {
  const workload = normalizeWorkload(input);
  const estimate = estimateWorkload(workload);
  const rateVariancePercent = workload.planning.rateVariancePercent;
  const varianceMultiplier = rateVariancePercent / 100;
  const baseTotal = amount(estimate.total);
  const budget = amount(workload.budget);
  const cases = [
    caseFor('low', 'Lower-rate case', baseTotal, Math.max(0, 1 - varianceMultiplier), budget),
    caseFor('base', 'Current plan', baseTotal, 1, budget),
    caseFor('high', 'Higher-rate case', baseTotal, 1 + varianceMultiplier, budget),
  ];

  return {
    rateVariancePercent,
    baseTotal,
    budget,
    varianceAmount: baseTotal * varianceMultiplier,
    cases,
    low: cases[0],
    base: cases[1],
    high: cases[2],
  };
}
