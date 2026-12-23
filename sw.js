/** Fingerprint of the files below, written by `npm run stamp`. */
const REVISION = 'c232dfe6d7b7';
const CACHE_NAME = `cloud-cost-calculator-${REVISION}`;
/** While developing, an edited file must never be masked by the cache. */
const LOCAL = ['localhost', '127.0.0.1'].includes(self.location.hostname);
const APP_SHELL = [
  './',
  './index.html',
  './site.webmanifest',
  './icons/cloud-cost-calculator.svg',
  './src/styles.css',
  './src/app.js',
  './src/allocation.js',
  './src/budget-milestones.js',
  './src/calculator.js',
  './src/charts.js',
  './src/commitments.js',
  './src/compare.js',
  './src/estimate-name.js',
  './src/export.js',
  './src/forecast.js',
  './src/pricing.js',
  './src/rate-audit.js',
  './src/readiness.js',
  './src/recommendations.js',
  './src/review-brief.js',
  './src/risk.js',
  './src/savings.js',
  './src/scenarios.js',
  './src/scene/cloud-model.js',
  './src/scene/distance.js',
  './src/scene/lightning.js',
  './src/scene/numerals.js',
  './src/scene/page.js',
  './src/scene/quality.js',
  './src/scene/renderer.js',
  './src/scene/scene.js',
  './src/scene/shaders.js',
  './src/scene/sky.js',
  './src/scene/sound.js',
  './src/scene/type-worker.js',
  './src/share.js',
  './src/state.js',
  './src/theme.js',
  './src/ui/barometer.js',
  './src/ui/controls.js',
  './src/ui/forecast-chart.js',
  './src/ui/lobe-labels.js',
  './src/ui/postcard.js',
  './src/ui/tween.js',
  './src/ui/feel.js',
  './src/undo.js',
  './src/validation.js',
];

self.addEventListener('install', (event) => {
  // Revalidate, so a new release is never filled from the browser's old copies.
  const files = APP_SHELL.map((file) => new Request(file, { cache: 'no-cache' }));
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(files)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/**
 * One release is cached whole under its own name, so it can be served without
 * asking the network. A newer one installs in the background for the next visit.
 */
async function fromCacheOrNetwork(request) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(request, { ignoreSearch: request.mode === 'navigate' });
  return cached ?? fromNetworkOrCache(request);
}

async function fromNetworkOrCache(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) {
      return cached;
    }
    if (request.mode === 'navigate') {
      return (await caches.match('./index.html')) ?? Response.error();
    }
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }
  event.respondWith(LOCAL ? fromNetworkOrCache(request) : fromCacheOrNetwork(request));
});
