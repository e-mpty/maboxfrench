import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

it('keeps frontend text free of common UTF-8 decoding errors', () => {
  // UTF-8 punctuation and French accents misread as Windows-1252.
  const corrupted = /\uFFFD|\u00E2[\u20AC\u201D]|\u00C2[\u00A0-\u00BF]|\u00C3[\u0080-\u00BF\u2014\u2030]/u;
  const errors = [];
  for (const file of readdirSync('frontend/src', { recursive: true })) {
    if (!/\.(tsx?|jsx?|json|css)$/.test(file)) continue;
    const source = readFileSync(join('frontend/src', file), 'utf8');
    source.split('\n').forEach((line, index) => {
      if (corrupted.test(line)) errors.push(file + ':' + (index + 1));
    });
  }
  expect(errors).toEqual([]);
});
