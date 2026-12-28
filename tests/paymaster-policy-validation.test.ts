import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPaymasterPool,
  validateSponsorshipEligibility,
  type PaymasterPolicy,
  type RelayRequest,
} from '../src/lib/gasless-paymaster-relay.js';

const SPONSOR = '0x1111111111111111111111111111111111111111';
const AGENT = '0x2222222222222222222222222222222222222222';
const TOKEN = '0x3333333333333333333333333333333333333333';

function params(policy: PaymasterPolicy = {
  maxGasLimitPerTx: 100n,
  allowedTokens: [TOKEN],
  dailyAgentGasCapWei: 1_000n,
}) {
  return { poolId: 'local', sponsor: SPONSOR, initialDepositWei: 1_000n, policy };
}

const request = (): RelayRequest => ({
  agent: AGENT,
  token: TOKEN,
  amount: 1n,
  estimatedGas: 10n,
  nonce: 'once',
  signature: 'local-unverified',
});

test('pool creation rejects missing or non-positive transaction gas limits before funding', () => {
  const invalidLimits: unknown[] = [undefined, 0n, -1n, 100, '100', Number.NaN];
  for (const maxGasLimitPerTx of invalidLimits) {
    let verifications = 0;
    assert.throws(
      () => createPaymasterPool(
        params({ maxGasLimitPerTx, allowedTokens: [TOKEN], dailyAgentGasCapWei: 1_000n } as PaymasterPolicy),
        () => {
          verifications++;
          return true;
        },
      ),
      /maxGasLimitPerTx/i,
      String(maxGasLimitPerTx),
    );
    assert.equal(verifications, 0, String(maxGasLimitPerTx));
  }
});

test('pool creation rejects missing or negative daily agent gas caps before funding', () => {
  const invalidCaps: unknown[] = [undefined, -1n, 1_000, '1000', 1.5];
  for (const dailyAgentGasCapWei of invalidCaps) {
    let verifications = 0;
    assert.throws(
      () => createPaymasterPool(
        params({ maxGasLimitPerTx: 100n, allowedTokens: [TOKEN], dailyAgentGasCapWei } as PaymasterPolicy),
        () => {
          verifications++;
          return true;
        },
      ),
      /dailyAgentGasCapWei/i,
      String(dailyAgentGasCapWei),
    );
    assert.equal(verifications, 0, String(dailyAgentGasCapWei));
  }
});

test('a missing policy object is rejected without throwing a type error', () => {
  assert.throws(
    () => createPaymasterPool({ ...params(), policy: undefined as unknown as PaymasterPolicy }, () => true),
    /policy must be an object/i,
  );
});

test('restored pools with malformed policies cannot authorize sponsorship', () => {
  const pool = createPaymasterPool(params(), () => true);
  const malformed = {
    ...pool,
    policy: { ...pool.policy, maxGasLimitPerTx: undefined, dailyAgentGasCapWei: undefined } as unknown as PaymasterPolicy,
  };
  const check = validateSponsorshipEligibility(malformed, request(), 1n);
  assert.equal(check.eligible, false);
  assert.match(check.reason ?? '', /policy is invalid/i);
});
