import assert from 'node:assert/strict';
import test from 'node:test';
import { buildPythonSnippet, buildTsSnippet } from '../src/lib/client-snippets.js';
import type { ServiceEndpoint, ServiceManifest } from '../src/types/service.js';

const service: ServiceManifest = {
  schema: 1,
  name: 'demo-service',
  display_name: 'Demo Service',
  description: 'A demo service used by the snippet guard tests.',
  maintainer: { github: 'demo' },
  status: 'testnet',
  base_url: 'https://demo.sandbox.gokite.ai',
  network: 'eip155:2368',
  pay_to: '0x1111111111111111111111111111111111111111',
  upstream: { name: 'demo', url: 'https://example.com' },
  endpoints: [],
  categories: ['other'],
};

const endpoint: ServiceEndpoint = {
  method: 'GET',
  path: '/v1/demo',
  summary: 'Demo endpoint for tests',
  price_usd: '0.001',
};

test('TS and Python signing snippets reject the zero payment recipient', () => {
  const zero = '0x' + '0'.repeat(40);
  const ts = buildTsSnippet(service, endpoint);
  assert.match(ts, new RegExp(`approved\\.payTo\\.toLowerCase\\(\\) === "${zero}"`));
  const python = buildPythonSnippet(service, endpoint);
  assert.match(python, new RegExp(`pay_to\\.lower\\(\\) == "${zero}"`));
  assert.match(python, /not isinstance\(asset, str\)/);
  assert.match(python, /not isinstance\(pay_to, str\)/);
});
