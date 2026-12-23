import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fingerprint, shellFiles } from '../scripts/stamp-worker.mjs';

const worker = readFileSync('sw.js', 'utf8');
const shell = shellFiles(worker);

describe('offline app shell', () => {
  it('caches every source module, so an installed copy cannot half-load', () => {
    const modules = readdirSync('src', { recursive: true })
      .map((file) => `./src/${String(file).replaceAll('\\', '/')}`)
      .filter((file) => file.endsWith('.js'));
    assert.deepEqual(modules.filter((file) => !shell.includes(file)), []);
  });

  it('is stamped with its contents, so a release always reaches installed copies', () => {
    assert.equal(worker.match(/REVISION = '([^']*)'/)[1], fingerprint(worker), 'run: npm run stamp');
  });

  it('lists only files that exist', () => {
    assert.deepEqual(shell.filter((file) => file !== './' && !existsSync(file)), []);
  });
});
