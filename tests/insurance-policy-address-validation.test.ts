import assert from 'node:assert/strict';
import test from 'node:test';
import { createInsurancePolicy } from '../src/lib/agent-collateral-insurance.js';

const BUYER = `0x${'11'.repeat(20)}` as const;
const PROVIDER = `0x${'22'.repeat(20)}` as const;
const ZERO = `0x${'00'.repeat(20)}` as const;

function createPolicy(overrides: Partial<Parameters<typeof createInsurancePolicy>[0]> = {}) {
  return createInsurancePolicy({
    buyerAgent: BUYER,
    providerAgent: PROVIDER,
    targetServiceUrl: 'https://service.example',
    insuredAmountWei: 100n,
    purchaseNonce: 1n,
    timestamp: 1000,
    ...overrides,
  }, () => true);
}

test('insurance policies reject zero addresses for buyer and provider agents', () => {
  for (const field of ['buyerAgent', 'providerAgent'] as const) {
    let verified = false;
    assert.throws(
      () => createInsurancePolicy({
        buyerAgent: BUYER,
        providerAgent: PROVIDER,
        targetServiceUrl: 'https://service.example',
        insuredAmountWei: 100n,
        purchaseNonce: 1n,
        timestamp: 1000,
        [field]: ZERO,
      }, () => {
        verified = true;
        return true;
      }),
      /Invalid (buyer|provider) agent address/,
      field,
    );
    assert.equal(verified, false, `${field} is validated before premium verification`);
  }
});

test('insurance policies keep accepting valid nonzero agent addresses', () => {
  const buyer = `0x${'ab'.repeat(20)}` as const;
  const policy = createPolicy({ buyerAgent: buyer });
  assert.equal(policy.buyerAgent, buyer);
  assert.equal(policy.status, 'active');
});
