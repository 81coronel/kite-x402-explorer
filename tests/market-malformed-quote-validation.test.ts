import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarketOracle, type FeeQuote } from '../src/lib/dynamic-fee-market-oracle.ts';

const provider = '0x1111111111111111111111111111111111111111' as const;
const client = '0x2222222222222222222222222222222222222222' as const;

function oracle() {
  const value = createMarketOracle({ quoteTtlSeconds: 60 }, 'local-key');
  value.registerProvider(provider, 100, 10_000n, 1000);
  return value;
}

function issuedQuote(): FeeQuote {
  return oracle().generateQuote(
    { providerAddress: provider, clientAddress: client, priorityTier: 'standard' },
    1000,
  );
}

test('malformed quote values are rejected without throwing', () => {
  const value = oracle();
  for (const malformed of [null, undefined, [], 'quote', 42]) {
    assert.deepEqual(value.verifyQuote(malformed as unknown as FeeQuote, 1010), {
      valid: false,
      reason: 'TAMPERED_DIGEST',
    });
  }
});

test('quotes with missing or wrongly typed fields return an invalid verdict', () => {
  const value = oracle();
  const quote = issuedQuote();

  for (const field of ['quoteId', 'providerAddress', 'clientAddress', 'quoteDigest'] as const) {
    for (const bad of [undefined, null, 42, {}]) {
      const malformed = { ...quote, [field]: bad } as unknown as FeeQuote;
      assert.deepEqual(value.verifyQuote(malformed, 1010), {
        valid: false,
        reason: 'TAMPERED_DIGEST',
      }, `${field}=${String(bad)}`);
    }
  }

  for (const field of ['baseFeeUnits', 'priorityTipUnits', 'totalFeeUnits'] as const) {
    for (const bad of [undefined, null, '10000', 10000]) {
      const malformed = { ...quote, [field]: bad } as unknown as FeeQuote;
      assert.deepEqual(value.verifyQuote(malformed, 1010), {
        valid: false,
        reason: 'TAMPERED_DIGEST',
      }, `${field}=${String(bad)}`);
    }
  }
});

test('a valid quote still verifies after malformed-input checks', () => {
  const value = oracle();
  const quote = issuedQuote();
  assert.deepEqual(value.verifyQuote(quote, 1010), {
    valid: true,
    effectiveFeeUnits: quote.totalFeeUnits,
  });
});
