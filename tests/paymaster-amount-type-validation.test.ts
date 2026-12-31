import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPaymasterPool,
  depositGasToPool,
  validateSponsorshipEligibility,
  executeSponsoredRelay,
  type PaymasterPolicy,
  type RelayRequest,
} from '../src/lib/gasless-paymaster-relay.js';

const SPONSOR = '0x1111111111111111111111111111111111111111';
const AGENT = '0x2222222222222222222222222222222222222222';
const TOKEN = '0x3333333333333333333333333333333333333333';

const DEFAULT_POLICY: PaymasterPolicy = {
  maxGasLimitPerTx: 250_000n,
  allowedTokens: [TOKEN],
  dailyAgentGasCapWei: 1_000_000_000_000_000n,
};

function createValidPool() {
  return createPaymasterPool({
    poolId: 'pool-amount-types',
    sponsor: SPONSOR,
    initialDepositWei: 10_000_000_000_000_000n,
    policy: DEFAULT_POLICY,
  }, () => true);
}

test('createPaymasterPool rejects non-bigint initial deposits', () => {
  for (const initialDepositWei of [100, '100', undefined, null] as unknown[]) {
    assert.throws(
      () => createPaymasterPool({
        poolId: 'pool-invalid-deposit',
        sponsor: SPONSOR,
        initialDepositWei: initialDepositWei as bigint,
        policy: DEFAULT_POLICY,
      }, () => true),
      /initialDepositWei must be a positive bigint/,
    );
  }
});

test('depositGasToPool rejects non-bigint amounts and invalid pool balances without mutating the pool', () => {
  const pool = createValidPool();
  for (const amountWei of [5, '5', undefined, null] as unknown[]) {
    assert.throws(
      () => depositGasToPool(pool, amountWei as bigint, () => true),
      /deposit amount must be a positive bigint/,
    );
  }
  assert.equal(pool.balanceWei, 10_000_000_000_000_000n);
  assert.throws(
    () => depositGasToPool({ ...pool, balanceWei: 5 as unknown as bigint }, 100n, () => true),
    /Pool balance must be a non-negative bigint/,
  );
});

test('validateSponsorshipEligibility returns ineligible for non-bigint relay terms instead of throwing', () => {
  const pool = createValidPool();
  const request: RelayRequest = {
    agent: AGENT,
    token: TOKEN,
    amount: 100n,
    estimatedGas: 100_000n,
    nonce: '0xnonce',
    signature: '0xsig',
  };

  assert.equal(validateSponsorshipEligibility(pool, request, 1_000_000_000n).eligible, true);
  for (const invalid of [
    { ...request, estimatedGas: 100_000 as unknown as bigint },
    { ...request, amount: '100' as unknown as bigint },
    { ...request, nonce: 123 as unknown as string },
  ]) {
    const result = validateSponsorshipEligibility(pool, invalid, 1_000_000_000n);
    assert.equal(result.eligible, false);
  }
  for (const gasPriceWei of [1_000_000_000, '1000000000'] as unknown[]) {
    const result = validateSponsorshipEligibility(pool, request, gasPriceWei as bigint);
    assert.equal(result.eligible, false);
  }
});

test('executeSponsoredRelay rejects non-bigint gas prices before signing or accounting', () => {
  const pool = createValidPool();
  const request: RelayRequest = {
    agent: AGENT,
    token: TOKEN,
    amount: 100n,
    estimatedGas: 100_000n,
    nonce: '0xnonce',
    signature: '0xsig',
  };
  assert.throws(
    () => executeSponsoredRelay(pool, request, 1_000_000_000 as unknown as bigint, () => true),
    /Sponsorship rejected/,
  );
  assert.equal(pool.balanceWei, 10_000_000_000_000_000n);
  assert.equal(pool.spentWei, 0n);
});
