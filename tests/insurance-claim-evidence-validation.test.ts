import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInsurancePolicy,
  submitInsuranceClaim,
  type InsurancePolicy,
} from '../src/lib/agent-collateral-insurance.ts';

const buyer = `0x${'11'.repeat(20)}` as const;
const provider = `0x${'22'.repeat(20)}` as const;
const url = 'https://agent-api.kite.ai/v1/infer';

function activePolicy(): InsurancePolicy {
  return createInsurancePolicy(
    {
      buyerAgent: buyer,
      providerAgent: provider,
      targetServiceUrl: url,
      insuredAmountWei: 100n,
      timestamp: 1000,
    },
    () => true,
  );
}

function claimParams(overrides: Record<string, unknown> = {}) {
  return {
    claimant: buyer,
    evidenceHash: '0x1234567890abcdef' as const,
    failureStatusCode: 503,
    timestamp: 2000,
    ...overrides,
  };
}

test('claim submission rejects malformed or zero evidence hashes', () => {
  for (const evidenceHash of ['', '0x', '0xzz', 'deadbeef', '0x0000', '0x00', null, 123]) {
    assert.throws(
      () => submitInsuranceClaim(activePolicy(), claimParams({ evidenceHash }) as never, () => true),
      /evidence hash/i,
      `evidenceHash ${String(evidenceHash)}`,
    );
  }
});

test('claim submission rejects non-error or malformed failure status codes', () => {
  for (const failureStatusCode of [200, 399, 600, 500.5, Number.NaN, Number.POSITIVE_INFINITY, '500']) {
    assert.throws(
      () => submitInsuranceClaim(activePolicy(), claimParams({ failureStatusCode }) as never, () => true),
      /failure status/i,
      `failureStatusCode ${String(failureStatusCode)}`,
    );
  }
});

test('claim submission rejects missing or blank claimants with a clear error', () => {
  for (const claimant of ['', '   ', null, undefined]) {
    assert.throws(
      () => submitInsuranceClaim(activePolicy(), claimParams({ claimant }) as never, () => true),
      /claimant/i,
      `claimant ${String(claimant)}`,
    );
  }
});

test('valid claims with hex evidence and an HTTP error status are still accepted', () => {
  const { policy, claim } = submitInsuranceClaim(
    activePolicy(),
    { claimant: buyer, evidenceHash: '0x1234', failureStatusCode: 503, timestamp: 2000 },
    () => true,
  );
  assert.equal(policy.status, 'claimed');
  assert.equal(claim.status, 'pending');
  assert.equal(claim.failureStatusCode, 503);
  assert.equal(claim.evidenceHash, '0x1234');
});
