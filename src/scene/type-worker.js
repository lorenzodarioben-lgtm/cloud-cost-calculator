/** Measures glyphs away from the main thread, so the page never waits for it. */

import { glyphField } from './distance.js';

self.addEventListener('message', ({ data: { index, pixels, em } }) => {
  const field = glyphField(pixels, em);
  self.postMessage({ index, field }, [field.buffer]);
});
