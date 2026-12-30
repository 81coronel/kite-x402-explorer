import assert from 'node:assert/strict';
import test from 'node:test';
import { baseUrlProblem } from '../src/lib/base-url.ts';
import { validateSubmission } from '../src/lib/registry-submission.ts';
import { isPublicAddress } from '../server/outbound.ts';
import { INITIAL_SERVICES } from '../src/services/sample-services.ts';

// server/outbound.ts blocks the deprecated 6to4 relay anycast prefix
// 192.88.99.0/24 because it is not a public destination. base_url validation
// lists "the same ranges the explorer's own probe refuses", so a manifest that
// passes the builder must not point at a host the probe will always reject.
test('base_url refuses the deprecated 6to4 relay anycast range', () => {
  for (const ip of ['192.88.99.0', '192.88.99.1', '192.88.99.255']) {
    assert.equal(isPublicAddress(ip), false, ip);
    assert.match(baseUrlProblem('https://' + ip) ?? '', /public host/, ip);
  }
  // Adjacent public addresses stay accepted.
  for (const ip of ['192.88.98.255', '192.88.100.1']) {
    assert.equal(isPublicAddress(ip), true, ip);
    assert.equal(baseUrlProblem('https://' + ip), null, ip);
  }
});

test('a submission cannot use a 6to4 relay anycast base_url', () => {
  const submission = validateSubmission({
    ...INITIAL_SERVICES[0], status: 'testnet', network: 'eip155:2368', base_url: 'https://192.88.99.1',
  });
  assert.equal(submission.valid, false);
  assert.deepEqual(submission.errors.map((e) => e.path), ['/base_url']);
});
