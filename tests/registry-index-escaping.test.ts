import assert from 'node:assert/strict';
import test from 'node:test';
import { buildServicesIndexRow } from '../src/lib/registry-index.js';
import { buildServiceReadme } from '../src/lib/registry-submission.js';
import type { ServiceManifest } from '../src/types/service.js';

const backslash = '\\';

const manifest: ServiceManifest = {
  schema: 1,
  name: 'index-escaping',
  display_name: 'Index escaping',
  description: 'Fixture service for services/README.md table escaping checks.',
  maintainer: { github: 'fixture' },
  status: 'testnet',
  network: 'eip155:2368',
  pay_to: '0x1111111111111111111111111111111111111111',
  upstream: { name: 'Fixture', url: 'https://example.com' },
  categories: ['other'],
  endpoints: [{
    method: 'GET',
    path: `/v1/a${backslash}|b`,
    summary: 'Path with a backslash right before a pipe',
    price_usd: '0.001',
  }],
};

test('the services/README.md row escapes backslashes before pipes, as the service README does', () => {
  const escapedPath = `/v1/a${backslash.repeat(3)}|b`;
  const row = buildServicesIndexRow(manifest);
  assert.equal(
    row,
    `| [index-escaping](index-escaping) | testnet | eip155:2368 | \`GET ${escapedPath}\` | @fixture |`,
  );
  // Same escaping as the service's own README table cell.
  const readmeRow = buildServiceReadme(manifest).split('\n').find((line) => line.includes('/v1/'));
  assert.ok(readmeRow?.includes(`\`${escapedPath}\``), readmeRow);
  // Splitting on unescaped pipes still yields the five table columns.
  const cells = row.split(/(?<!\\)(?:\\\\)*\|/);
  assert.equal(cells.length, 7, 'one leading and trailing empty cell around five columns');
});
