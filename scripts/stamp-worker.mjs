/**
 * Stamps sw.js with a fingerprint of everything it caches.
 *
 * Installed copies load from their cache, so the cache name has to change
 * whenever any cached file does. Run `npm run stamp` before releasing; the
 * offline test fails while the stamp is out of date.
 */

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function shellFiles(worker) {
  return [...worker.match(/APP_SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'([^']+)'/g)].map((match) => match[1]);
}

export function fingerprint(worker) {
  const hash = createHash('sha256');
  for (const file of shellFiles(worker).filter((name) => name !== './')) {
    // Line endings differ between checkouts; the content does not.
    hash.update(file).update(readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
  }
  return hash.digest('hex').slice(0, 12);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const worker = readFileSync('sw.js', 'utf8');
  const stamp = fingerprint(worker);
  writeFileSync('sw.js', worker.replace(/const REVISION = '[^']*';/, `const REVISION = '${stamp}';`));
  process.stdout.write(`sw.js stamped ${stamp}\n`);
}
