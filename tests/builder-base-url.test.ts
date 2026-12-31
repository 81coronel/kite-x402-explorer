import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ManifestBuilderView } from '../src/components/builder/ManifestBuilderView.tsx';
import { BaseUrlField } from '../src/components/builder/BaseUrlField.tsx';
import { baseUrlProblem, baseUrlRequired, withBaseUrl } from '../src/lib/base-url.ts';
import { validateSubmission } from '../src/lib/registry-submission.ts';
import { validateServiceManifest } from '../src/services/schema-validator.ts';
import { INITIAL_SERVICES } from '../src/services/sample-services.ts';
import type { ServiceManifest } from '../src/types/service.ts';

test('the builder has a base_url input showing the template value', () => {
  // The registry schema requires base_url for testnet and live services, and
  // the builder had no field for it: a service started from the custom
  // template could never be switched to testnet or live and still validate.
  const html = renderToStaticMarkup(React.createElement(ManifestBuilderView, { onTestInPlayground: () => {} }));
  assert.match(html, /aria-label="Service base URL"[^>]*value="https:\/\/reasoning\.sandbox\.gokite\.ai"/);
});

test('a draft without base_url becomes a valid testnet manifest once the field is filled', () => {
  const { base_url: _omit, ...draft } = { ...INITIAL_SERVICES[0], status: 'draft' as const, network: 'eip155:2368' as const };
  const testnet: ServiceManifest = { ...draft, status: 'testnet' };
  assert.equal(validateServiceManifest(draft).valid, true);
  assert.equal(validateServiceManifest(testnet).valid, false);
  assert.equal(validateServiceManifest(withBaseUrl(testnet, 'https://weather.example.com')).valid, true);
});

test('clearing the field removes base_url instead of writing an empty string', () => {
  const cleared = withBaseUrl({ ...INITIAL_SERVICES[0], status: 'draft' }, '');
  assert.equal('base_url' in cleared, false);
  assert.equal(validateServiceManifest(cleared).valid, true);
});

test('only draft services may omit base_url', () => {
  assert.equal(baseUrlRequired('draft'), false);
  assert.equal(baseUrlRequired('testnet'), true);
  assert.equal(baseUrlRequired('live'), true);
});

test('baseUrlProblem follows the registry pattern', () => {
  assert.equal(baseUrlProblem(''), null);
  assert.equal(baseUrlProblem('https://api.example.com'), null);
  assert.equal(baseUrlProblem('https://api.example.com:8443'), null);
  for (const bad of ['http://api.example.com', 'https://api.example.com/', 'https://api.example.com/v1', 'api.example.com', 'https://api example.com']) {
    assert.match(baseUrlProblem(bad) ?? '', /https origin only/, bad);
    assert.equal(validateServiceManifest({ ...INITIAL_SERVICES[0], base_url: bad }).valid, false, bad);
  }
});

test('the field marks a missing base_url only when it is required', () => {
  const missing = renderToStaticMarkup(React.createElement(BaseUrlField, { value: undefined, required: true, onChange: () => {} }));
  assert.match(missing, /required unless status is draft/);
  assert.match(missing, /registry rejects a testnet or live service/);
  const draft = renderToStaticMarkup(React.createElement(BaseUrlField, { value: undefined, required: false, onChange: () => {} }));
  assert.match(draft, /optional for drafts/);
  assert.doesNotMatch(draft, /registry rejects/);
  const bad = renderToStaticMarkup(React.createElement(BaseUrlField, { value: 'https://x.example.com/v1', required: true, onChange: () => {} }));
  assert.match(bad, /role="alert"/);
});

test('base URL must resolve to an HTTPS origin without extra URL components', () => {
  for (const suffix of ['?preview', '#section', '?', '#', ':65536', ':invalid', '\\path']) {
    assert.match(baseUrlProblem('https://api.example.com' + suffix) ?? '', /https origin only/, suffix);
  }
  assert.ok(baseUrlProblem('https://user@api.example.com'));
  assert.equal(baseUrlProblem('https://[2606:4700::1111]:8443'), null);
});

// CONTRIBUTING.md of the registry: Kite Passport fetches base_url + path
// server-side, so localhost and private hosts fail. The registry CI does not
// check this, so such a manifest was accepted and could never be called.
test('base URL must be a host Kite Passport can reach from the internet', () => {
  const local = [
    'https://localhost', 'https://localhost:8443', 'https://LOCALHOST.', 'https://api.localhost', 'https://printer.local',
    'https://svc.internal', 'https://nas.home.arpa',
    'https://127.0.0.1', 'https://127.1', 'https://0x7f000001', 'https://10.0.0.5', 'https://172.20.1.1:8443',
    'https://192.168.1.5', 'https://169.254.169.254', 'https://100.64.0.1', 'https://0.0.0.0',
    'https://[::1]', 'https://[::1]:8443', 'https://[fe80::1]', 'https://[fd00::1]', 'https://[::ffff:127.0.0.1]', 'https://[2001:db8::1]',
  ];
  for (const url of local) {
    assert.match(baseUrlProblem(url) ?? '', /public host/, url);
  }
  for (const url of ['https://api.example.com', 'https://8.8.8.8', 'https://172.32.0.1', 'https://[2606:4700::1111]', 'https://localhost-tools.example.com', 'https://local.example.com']) {
    assert.equal(baseUrlProblem(url), null, url);
  }
  for (const svc of INITIAL_SERVICES) {
    if (svc.base_url) assert.equal(baseUrlProblem(svc.base_url), null, svc.name);
  }
  // The submission modal hands out no link or script for it.
  const submission = validateSubmission({ ...INITIAL_SERVICES[0], status: 'testnet', network: 'eip155:2368', base_url: 'https://localhost:8443' });
  assert.equal(submission.valid, false);
  assert.deepEqual(submission.errors.map((e) => e.path), ['/base_url']);
});

// 2001::/23 (Teredo), 2001:db8::/32, 2002::/16 (6to4) and 3fff::/20 are refused by
// the explorer's own outbound probe, so a base_url there can never be called.
test('base URL refuses IPv6 ranges that are not globally reachable unicast', () => {
  const reserved = [
    'https://[2001::1]', 'https://[2001:0:ffff:7f00:1::]', 'https://[2001::ffff:7f00:1]', 'https://[2001:2::1]', 'https://[2001:10::1]',
    'https://[2001:20::1]', 'https://[2002:7f00:1::1]', 'https://[2002:a00:1::1]', 'https://[3fff::1]', 'https://[3fff:fff::1]',
  ];
  for (const url of reserved) {
    assert.match(baseUrlProblem(url) ?? '', /public host/, url);
  }
  for (const url of ['https://[2001:4860:4860::8888]', 'https://[2404:6800:4003::1]:8443', 'https://[3fff:1000::1]']) {
    assert.equal(baseUrlProblem(url), null, url);
  }
});
