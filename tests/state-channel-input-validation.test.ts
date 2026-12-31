import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateCloseProof,
  openStateChannel,
  updateChannelState,
} from '../src/lib/p2p-state-channel.js';

const sender = `0x${'11'.repeat(20)}` as const;
const receiver = `0x${'22'.repeat(20)}` as const;
const zeroAddress = `0x${'00'.repeat(20)}` as const;
const open = (params: Parameters<typeof openStateChannel>[0]) => openStateChannel(params, () => true);

test('state channels reject zero sender and receiver addresses', () => {
  assert.throws(
    () => open({ sender: zeroAddress, receiver, depositAmountWei: 100n }),
    /Invalid sender address/,
  );
  assert.throws(
    () => open({ sender, receiver: zeroAddress, depositAmountWei: 100n }),
    /Invalid receiver address/,
  );
});

test('state channel deposits must be positive bigint values', () => {
  for (const depositAmountWei of [100, '100', null, {}]) {
    assert.throws(
      () => open({ sender, receiver, depositAmountWei: depositAmountWei as unknown as bigint }),
      { message: 'Deposit amount must be positive' },
    );
  }
  assert.throws(() => open({ sender, receiver, depositAmountWei: 0n }), /positive/);
  assert.throws(() => open({ sender, receiver, depositAmountWei: -1n }), /positive/);
});

test('state channel updates and close proofs reject non-bigint amounts', () => {
  const channel = open({ sender, receiver, depositAmountWei: 100n, timestamp: 1000 });
  assert.throws(
    () => updateChannelState(channel, 10 as unknown as bigint, 1001),
    /Transferred amount must be a bigint/,
  );

  const { channel: updated, update } = updateChannelState(channel, 10n, 1001);
  assert.throws(
    () => generateCloseProof(updated, { ...update, transferredAmountWei: 10 as unknown as bigint }, () => true),
    { message: 'Invalid channel state update' },
  );
});

test('valid bigint channel operations continue to close with exact payouts', () => {
  const channel = open({ sender, receiver, depositAmountWei: 100n, timestamp: 1000 });
  const { channel: updated, update } = updateChannelState(channel, 40n, 1001);
  const proof = generateCloseProof(updated, update, () => true);
  assert.equal(proof.paymentToReceiverWei, 40n);
  assert.equal(proof.refundToSenderWei, 60n);
});
