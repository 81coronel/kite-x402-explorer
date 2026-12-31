import assert from 'node:assert/strict';
import test from 'node:test';
import { auditX402ChallengeTarget, assertSafeSigningTarget } from '../src/lib/target-guard.js';
import { KITE_CHAINS } from '../src/types/kite.js';
import type { X402AcceptOption } from '../src/types/x402.js';

const recipient = '0x2222222222222222222222222222222222222222' as const;

function challenge(overrides: Record<string, unknown> = {}): X402AcceptOption {
  return {
    scheme: 'exact',
    network: 'eip155:2368',
    asset: KITE_CHAINS['eip155:2368'].assetAddress,
    amount: '1000',
    payTo: recipient,
    maxTimeoutSeconds: 60,
    ...overrides,
  } as X402AcceptOption;
}

for (const timeout of [0, -1, -60, Number.NaN, Number.POSITIVE_INFINITY, '9999', null]) {
  test(`timeout ${String(timeout)} is rejected as INVALID_TIMEOUT and blocks signing`, () => {
    const accept = challenge({ maxTimeoutSeconds: timeout });
    const verdict = auditX402ChallengeTarget(accept);
    assert.equal(verdict.isSafe, false, JSON.stringify({ timeout }));
    const violation = verdict.violations.find((v) => v.code === 'INVALID_TIMEOUT');
    assert.ok(violation, JSON.stringify(verdict.violations));
    assert.equal(violation.severity, 'HIGH');
    assert.throws(
      () => assertSafeSigningTarget(accept, recipient, 'eip155:2368', 'sandbox', 'server'),
      /timeout/i,
    );
  });
}

test('an omitted timeout is not an invalid challenge', () => {
  const verdict = auditX402ChallengeTarget(challenge({ maxTimeoutSeconds: undefined }));
  assert.equal(verdict.violations.some((v) => v.code === 'INVALID_TIMEOUT'), false);
  assert.equal(verdict.isSafe, true, JSON.stringify(verdict.violations));
});

test('a positive timeout above the policy maximum stays a warning, not a rejection', () => {
  for (const timeout of [3601, 1e9]) {
    const verdict = auditX402ChallengeTarget(challenge({ maxTimeoutSeconds: timeout }));
    assert.ok(verdict.violations.some((v) => v.code === 'SUSPICIOUS_HIGH_TIMEOUT'));
    assert.ok(!verdict.violations.some((v) => v.code === 'INVALID_TIMEOUT'));
    assert.equal(verdict.isSafe, true, JSON.stringify({ timeout, violations: verdict.violations }));
  }
});

test('a fractional positive timeout is flagged as suspicious rather than silently accepted', () => {
  const verdict = auditX402ChallengeTarget(challenge({ maxTimeoutSeconds: 60.5 }));
  assert.ok(verdict.violations.some((v) => v.code === 'SUSPICIOUS_HIGH_TIMEOUT'));
});

test('the policy boundary and the smallest positive timeout are accepted', () => {
  assert.equal(auditX402ChallengeTarget(challenge({ maxTimeoutSeconds: 3600 })).isSafe, true);
  assert.equal(auditX402ChallengeTarget(challenge({ maxTimeoutSeconds: 1 })).isSafe, true);
});
