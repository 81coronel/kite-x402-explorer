import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEscrowContract,
  openEscrowDispute,
  type EscrowContract,
} from '../src/lib/autonomous-escrow-arbitration.js';

const buyer = `0x${'11'.repeat(20)}` as const;
const provider = `0x${'22'.repeat(20)}` as const;
const arbiter = `0x${'33'.repeat(20)}` as const;
const taskSpecHash = `0x${'ab'.repeat(32)}` as const;
const evidenceHash = `0x${'cd'.repeat(32)}` as const;

function makeEscrow(timestamp: number): EscrowContract {
  return createEscrowContract(
    {
      buyer,
      provider,
      arbiters: [arbiter],
      escrowAmountWei: 100n,
      taskSpecHash,
      timestamp,
    },
    () => true,
  );
}

test('rejects a dispute dated before the escrow was created', () => {
  const escrow = makeEscrow(1_000);
  let verified = 0;
  assert.throws(
    () =>
      openEscrowDispute(
        escrow,
        {
          initiator: buyer,
          disputeReason: 'provider failed to deliver',
          evidenceHash,
          timestamp: 999,
        },
        () => {
          verified++;
          return true;
        },
      ),
    /Dispute timestamp cannot precede escrow creation/,
  );
  assert.equal(verified, 0);
});

test('accepts a dispute opened at the escrow creation timestamp', () => {
  const escrow = makeEscrow(1_000);
  const { dispute } = openEscrowDispute(
    escrow,
    {
      initiator: provider,
      disputeReason: 'buyer refused to release funds',
      evidenceHash,
      timestamp: 1_000,
    },
    () => true,
  );
  assert.equal(dispute.createdAt, 1_000);
});
