/**
 * Forward cost forecast helpers.
 *
 * Forecasting deliberately compounds the current monthly estimate by a user
 * supplied planning-growth assumption. It is not a prediction or a live AWS
 * price feed; the returned rows make every assumption auditable in the UI,
 * exports, and scenario comparisons.
 */

import { estimateWorkload } from './calculator.js';
import { normalizeWorkload } from './state.js';

function positiveAmount(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0;
}

/**
 * Produce one bounded, deterministic projection row for each planning month.
 * The base month is the current estimate; growth starts affecting month two.
 */
export function buildForecast(input) {
  const workload = normalizeWorkload(input);
  const estimate = estimateWorkload(workload);
  const baseMonthlyTotal = positiveAmount(estimate.total);
  const { horizonMonths, monthlyGrowthPercent } = workload.planning;
  const growthMultiplier = 1 + monthlyGrowthPercent / 100;
  const months = Array.from({ length: horizonMonths }, (_, index) => {
    const amount = baseMonthlyTotal * growthMultiplier ** index;
    return {
      month: index + 1,
      label: `Month ${index + 1}`,
      amount,
      budgetDelta: workload.budget > 0 ? workload.budget - amount : null,
      overBudget: workload.budget > 0 && amount > workload.budget,
    };
  });
  const horizonTotal = months.reduce((total, month) => total + month.amount, 0);
  const finalMonthTotal = months.at(-1)?.amount ?? 0;
  const firstOverBudgetMonth = months.find((month) => month.overBudget)?.month ?? null;

  return {
    horizonMonths,
    monthlyGrowthPercent,
    baseMonthlyTotal,
    finalMonthTotal,
    horizonTotal,
    averageMonthlyTotal: horizonMonths > 0 ? horizonTotal / horizonMonths : 0,
    annualizedRunRate: finalMonthTotal * 12,
    growthAmount: monthlyGrowthPercent === 0
      ? 0
      : Math.max(0, horizonTotal - baseMonthlyTotal * horizonMonths),
    budget: workload.budget,
    monthsOverBudget: months.filter((month) => month.overBudget).length,
    firstOverBudgetMonth,
    months,
  };
}
