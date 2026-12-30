import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DirectoryProvenanceDetails } from '../src/components/directory/DirectoryProvenanceDetails.tsx';
import type { DirectoryProvenance } from '../src/services/directory-client.ts';

const commit = 'b'.repeat(40);

function render(fetchedAt: string | null): string {
  const registry: DirectoryProvenance = {
    source: 'official',
    commit,
    fetchedAt,
    stale: false,
    error: null,
    errors: [],
  };
  return renderToStaticMarkup(React.createElement(DirectoryProvenanceDetails, { registry }));
}

test('an unparseable last fetch time is shown as unavailable instead of Invalid Date', () => {
  const html = render('not-a-date');
  assert.doesNotMatch(html, /Invalid Date/);
  assert.doesNotMatch(html, /<time\b/);
  assert.match(html, /<dt>Last successful fetch<\/dt><dd>Unavailable<\/dd>/);
});

test('a valid last fetch time keeps its machine-readable timestamp and commit source', () => {
  const fetchedAt = '2026-11-22T02:01:02.000Z';
  const html = render(fetchedAt);
  assert.ok(html.toLowerCase().includes(`<time datetime="${fetchedAt.toLowerCase()}">`));
  assert.ok(html.includes(`href="https://github.com/gokite-ai/kite-x402-services/commit/${commit}"`));
});
