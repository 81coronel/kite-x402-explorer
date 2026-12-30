import assert from 'node:assert/strict';
import test from 'node:test';
import { createEscrowContract } from '../src/lib/autonomous-escrow-arbitration.js';

const buyer = `0x${'11'.repeat(20)}` as const;
const provider = `0x${'22'.repeat(20)}` as const;
const arbiter = `0x${'33'.repeat(20)}` as const;
const zeroAddress = `0x${'0'.repeat(40)}` as const;
const taskSpecHash = `0x${'ab'.repeat(32)}` as const;

function baseParams() {
  return {
    buyer,
    provider,
    arbiters: [arbiter],
    thresholdVotes: 1,
    escrowAmountWei: 100n,
    taskSpecHash,
  };
}

test('createEscrowContract rejects the zero address as buyer, provider, or arbiter before verification', () => {
  const cases = [
    { ...baseParams(), buyer: zeroAddress },
    { ...baseParams(), provider: zeroAddress },
    { ...baseParams(), arbiters: [zeroAddress] },
  ];
  for (const params of cases) {
    let verified = false;
    assert.throws(
      () =>
        createEscrowContract(params, () => {
          verified = true;
          return true;
        }),
      /invalid (buyer|provider|arbiter) address/i,
    );
    assert.equal(verified, false);
  }
});

test('createEscrowContract still accepts a verified escrow with nonzero parties', () => {
  const escrow = createEscrowContract(baseParams(), () => true);
  assert.equal(escrow.buyer, buyer);
  assert.equal(escrow.provider, provider);
  assert.deepEqual(escrow.arbiters, [arbiter]);
  assert.equal(escrow.status, 'funded');
});
