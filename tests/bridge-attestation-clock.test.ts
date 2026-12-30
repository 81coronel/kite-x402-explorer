import assert from 'node:assert/strict';
import test from 'node:test';
import {
  attestBridgeFulfillment,
  createBridgeIntent,
} from '../src/lib/cross-chain-settlement-bridge.js';

const token = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' as const;
const recipient = '0x1111111111111111111111111111111111111111' as const;
const relayer = '0x2222222222222222222222222222222222222222' as const;
const txHash = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcdefabcd' as const;

function pendingIntent() {
  return createBridgeIntent({
    sourceChainId: 1,
    sourceToken: token,
    sourceAmountWei: 100_000_000n,
    destinationRecipient: recipient,
    nonce: 42n,
    timestamp: 1000,
  });
}

test('rejects bridge attestations dated before the intent was created', () => {
  const intent = pendingIntent();
  const proof = {
    relayerAddress: relayer,
    destinationTxHash: txHash,
    destinationChainId: intent.destinationChainId,
    destinationRecipient: recipient,
    destinationAmountWei: intent.minDestinationAmountWei,
    timestamp: 999,
  };
  let verified = false;
  assert.throws(() => attestBridgeFulfillment(intent, proof, () => {
    verified = true;
    return true;
  }), /precede intent creation/i);
  assert.equal(verified, false);
  assert.equal(intent.status, 'pending');
});

test('rejects malformed intent creation clocks before settling', () => {
  const intent = { ...pendingIntent(), createdAt: Number.NaN };
  assert.throws(() => attestBridgeFulfillment(intent, {
    relayerAddress: relayer,
    destinationTxHash: txHash,
    destinationChainId: intent.destinationChainId,
    destinationRecipient: recipient,
    destinationAmountWei: intent.minDestinationAmountWei,
    timestamp: 2000,
  }, () => true), /creation timestamp/i);
});

test('attestation at the intent creation timestamp is still accepted', () => {
  const intent = pendingIntent();
  const settled = attestBridgeFulfillment(intent, {
    relayerAddress: relayer,
    destinationTxHash: txHash,
    destinationChainId: intent.destinationChainId,
    destinationRecipient: recipient,
    destinationAmountWei: intent.minDestinationAmountWei,
    timestamp: 1000,
  }, () => true);
  assert.equal(settled.status, 'settled');
});
