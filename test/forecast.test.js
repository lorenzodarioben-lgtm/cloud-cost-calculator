import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildForecast } from '../src/forecast.js';
import { createDefaultWorkload } from '../src/state.js';
import { estimateWorkload } from '../src/calculator.js';

describe('buildForecast', () => {
  it('starts from the current estimate and projects the default 12-month horizon', () => {
    const workload = createDefaultWorkload();
    const forecast = buildForecast(workload);
    const estimate = estimateWorkload(workload);

    assert.equal(forecast.horizonMonths, 12);
    assert.equal(forecast.months.length, 12);
    assert.equal(forecast.baseMonthlyTotal, estimate.total);
    assert.equal(forecast.finalMonthTotal, estimate.total);
    assert.equal(Number(forecast.horizonTotal.toFixed(3)), Number((estimate.total * 12).toFixed(3)));
    assert.equal(forecast.growthAmount, 0);
  });

  it('compounds monthly growth after the base month and reports the ending run rate', () => {
    const workload = createDefaultWorkload();
    workload.budget = 11;
    workload.planning = { horizonMonths: 3, monthlyGrowthPercent: 10, contingencyPercent: 0 };
    const forecast = buildForecast(workload);

    assert.deepEqual(
      forecast.months.map((month) => Number(month.amount.toFixed(3))),
      [9.992, 10.991, 12.09],
    );
    assert.equal(Number(forecast.horizonTotal.toFixed(3)), 33.074);
    assert.equal(Number(forecast.annualizedRunRate.toFixed(3)), 145.084);
    assert.equal(forecast.firstOverBudgetMonth, 3);
    assert.equal(forecast.monthsOverBudget, 1);
  });

  it('keeps no-budget forecasts informative without pretending a budget check exists', () => {
    const workload = createDefaultWorkload();
    workload.budget = 0;
    workload.planning.horizonMonths = 2;
    const forecast = buildForecast(workload);

    assert.equal(forecast.firstOverBudgetMonth, null);
    assert.equal(forecast.monthsOverBudget, 0);
    assert.equal(forecast.months[0].budgetDelta, null);
    assert.equal(forecast.months[0].overBudget, false);
  });

  it('normalizes malformed forecast settings before calculating a bounded projection', () => {
    const forecast = buildForecast({
      planning: { horizonMonths: 999, monthlyGrowthPercent: Infinity },
      services: { ec2: { enabled: false }, ebs: { enabled: false } },
    });

    assert.equal(forecast.horizonMonths, 60);
    assert.equal(forecast.monthlyGrowthPercent, 0);
    assert.equal(forecast.horizonTotal, 0);
  });
});
