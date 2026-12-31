import test from 'node:test';
import assert from 'node:assert/strict';
import {
  openStreamChannel,
  allocateStreamTicket,
  shouldTriggerCheckpoint,
  closeOrSettleChannel,
  type StreamChannelState,
} from '../src/lib/stream-channel-router.js';

const payer = '0x1111111111111111111111111111111111111111' as const;
const recipient = '0x2222222222222222222222222222222222222222' as const;

test('openStreamChannel rejects non-bigint capacity and threshold without Arithmetic TypeErrors', () => {
  for (const capacity of [100, '100', null, undefined]) {
    assert.throws(
      () => openStreamChannel('bad-capacity', payer, recipient, capacity as unknown as bigint),
      /capacity must be a positive bigint/i,
    );
  }
  for (const threshold of [50, '50', null]) {
    assert.throws(
      () => openStreamChannel('bad-threshold', payer, recipient, 100n, threshold as unknown as bigint),
      /threshold must be a positive bigint/i,
    );
  }
});

test('allocateStreamTicket rejects non-bigint chunk costs without mutating the channel', () => {
  const channel = openStreamChannel('typed-cost', payer, recipient, 100n);
  for (const chunkCost of [10, '10', null, undefined]) {
    assert.throws(
      () => allocateStreamTicket(channel, chunkCost as unknown as bigint),
      /Ticket cost must be a positive bigint/i,
    );
  }
  assert.equal(channel.currentNonce, 0);
  assert.equal(channel.totalCumulativeWei, 0n);
});

test('closeOrSettleChannel and shouldTriggerCheckpoint reject numeric accounting values', () => {
  const opened = openStreamChannel('typed-state', payer, recipient, 100n);
  const numericState = { ...opened, totalCumulativeWei: 60, settlementThresholdWei: 50 } as unknown as StreamChannelState;
  assert.equal(shouldTriggerCheckpoint(numericState), false);
  assert.throws(() => closeOrSettleChannel(numericState, true), /Invalid stream channel accounting state/);
});

test('well-formed bigint channels still settle normally', () => {
  const opened = openStreamChannel('valid', payer, recipient, 100n, 50n);
  const { channel } = allocateStreamTicket(opened, 50n);
  assert.equal(shouldTriggerCheckpoint(channel), true);
  const settled = closeOrSettleChannel(channel);
  assert.equal(settled.settlement.totalSettledWei, 50n);
  assert.equal(settled.channel.settledCumulativeWei, 50n);
});
