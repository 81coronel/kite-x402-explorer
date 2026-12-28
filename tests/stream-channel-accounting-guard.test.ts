import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateStreamTicket, openStreamChannel } from '../src/lib/stream-channel-router.js';

const payer = '0x1111111111111111111111111111111111111111' as const;
const recipient = '0x2222222222222222222222222222222222222222' as const;

test('allocateStreamTicket rejects negative or inconsistent channel accounting state', () => {
  const opened = openStreamChannel('corrupt', payer, recipient, 100n);
  const negative = { ...opened, totalCumulativeWei: -10n };
  assert.throws(() => allocateStreamTicket(negative, 10n), /accounting state/i);

  const settledBeyondTotal = { ...opened, totalCumulativeWei: 30n, settledCumulativeWei: 40n };
  assert.throws(() => allocateStreamTicket(settledBeyondTotal, 5n), /accounting state/i);

  const invalidThreshold = { ...opened, settlementThresholdWei: 0n };
  assert.throws(() => allocateStreamTicket(invalidThreshold, 5n), /accounting state/i);
});

test('allocateStreamTicket rejects invalid or exhausted nonces', () => {
  const opened = openStreamChannel('nonce-check', payer, recipient, 100n);
  assert.throws(() => allocateStreamTicket({ ...opened, currentNonce: 1.5 }, 1n), /accounting state/i);
  assert.throws(() => allocateStreamTicket({ ...opened, currentNonce: -1 }, 1n), /accounting state/i);
  assert.throws(
    () => allocateStreamTicket({ ...opened, currentNonce: Number.MAX_SAFE_INTEGER }, 1n),
    /nonce/i,
  );
});

test('allocateStreamTicket still issues valid tickets from a well-formed channel', () => {
  const opened = openStreamChannel('valid', payer, recipient, 100n);
  const { channel, ticket } = allocateStreamTicket(opened, 25n);
  assert.equal(ticket.sequenceNonce, 1);
  assert.equal(ticket.cumulativeWei, 25n);
  assert.equal(channel.totalCumulativeWei, 25n);
});
