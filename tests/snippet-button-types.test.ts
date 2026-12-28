import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CodeSnippetGenerator } from '../src/components/common/CodeSnippetGenerator.js';
import type { ServiceEndpoint, ServiceManifest } from '../src/types/service.js';

const service: ServiceManifest = {
  schema: 1, name: 'button-type-test', display_name: 'Button type test', description: 'Fixture',
  maintainer: { github: 'fixture', contact: 'fixture@example.com' },
  status: 'testnet', base_url: 'https://example.com', network: 'eip155:2368',
  pay_to: '0x1111111111111111111111111111111111111111',
  upstream: { name: 'fixture', url: 'https://example.com' }, categories: ['other'],
  endpoints: [],
};
const endpoint: ServiceEndpoint = {
  method: 'GET', path: '/v1/search', summary: 'Fixture', price_usd: '0.001',
};

test('every snippet tab and copy control opts out of implicit form submission', () => {
  const html = renderToStaticMarkup(
    React.createElement('form', null, React.createElement(CodeSnippetGenerator, { service, endpoint })),
  );
  const buttons = html.match(/<button\b[^>]*>/g) ?? [];
  assert.equal(buttons.length, 9, 'eight tabs plus the copy control are rendered');
  for (const button of buttons) {
    assert.match(button, /\btype="button"/);
  }
  assert.doesNotMatch(html, /\btype="submit"/);
});
