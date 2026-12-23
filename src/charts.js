/**
 * Cost breakdown data helpers. Pure and unit-testable in Node; the cloud, the
 * strata bar, and the scenario postcards all draw from the same colours.
 */

/**
 * Stable colour per service, in an order validated for colour-vision
 * deficiency between neighbours. styles.css carries lighter-surface steps.
 */
export const SERVICE_COLORS = Object.freeze({
  ec2: '#338ced',
  ebs: '#e76624',
  s3: '#00a888',
  rds: '#d28e05',
  dataTransfer: '#e24d8b',
  additional: '#0aac23',
  contingency: '#9887ef',
});

const FALLBACK_COLOR = '#94a3b8';

/** Enabled, non-zero services with their share of the total, largest first. */
export function breakdownData(estimate) {
  const services = estimate.services.filter((service) => service.enabled && service.amount > 0);
  const total = services.reduce((sum, service) => sum + service.amount, 0);
  return services
    .map((service) => ({
      id: service.id,
      label: service.label,
      amount: service.amount,
      share: total > 0 ? service.amount / total : 0,
      color: SERVICE_COLORS[service.id] ?? FALLBACK_COLOR,
    }))
    .sort((a, b) => b.amount - a.amount);
}

/**
 * Turn breakdown data into donut segments using a path length of 100, so
 * dash/offset values are direct percentages. Offsets accumulate clockwise.
 */
export function donutSegments(data) {
  let cumulative = 0;
  return data.map((slice) => {
    const dash = slice.share * 100;
    // `|| 0` collapses the -0 produced when cumulative is 0.
    const segment = { ...slice, dash, gap: 100 - dash, offset: -cumulative * 100 || 0 };
    cumulative += slice.share;
    return segment;
  });
}
