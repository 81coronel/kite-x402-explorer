import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateBridgeRouteQuote,
  createBridgeIntent,
  KITE_TESTNET_CHAIN_ID,
} from '../src/lib/cross-chain-settlement-bridge.js';

const token = '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' as const;
const recipient = '0x1111111111111111111111111111111111111111' as const;

test('bridge route quotes reject invalid chain IDs', () => {
  for (const chainId of [NaN, Infinity, -Infinity, -1, 0, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => calculateBridgeRouteQuote({
      sourceChainId: chainId,
      destinationChainId: KITE_TESTNET_CHAIN_ID,
      sourceAmountWei: 1_000n,
    }), /chain IDs/i, `source ${chainId}`);
    assert.throws(() => calculateBridgeRouteQuote({
      sourceChainId: 1,
      destinationChainId: chainId,
      sourceAmountWei: 1_000n,
    }), /chain IDs/i, `destination ${chainId}`);
  }
});

test('bridge intents reject invalid source and destination chain IDs', () => {
  for (const overrides of [{ sourceChainId: 0 }, { sourceChainId: NaN }, { destinationChainId: -5 }]) {
    assert.throws(() => createBridgeIntent({
      sourceChainId: 1,
      sourceToken: token,
      sourceAmountWei: 1_000n,
      destinationRecipient: recipient,
      timestamp: 1000,
      ...overrides,
    }), /chain IDs/i, JSON.stringify(overrides));
  }
});

test('valid chain IDs still produce bridge quotes and intents', () => {
  const quote = calculateBridgeRouteQuote({
    sourceChainId: 42161,
    destinationChainId: KITE_TESTNET_CHAIN_ID,
    sourceAmountWei: 1_000n,
  });
  assert.equal(quote.sourceChainId, 42161);
  assert.equal(quote.destinationChainId, KITE_TESTNET_CHAIN_ID);

  const intent = createBridgeIntent({
    sourceChainId: 42161,
    sourceToken: token,
    sourceAmountWei: 1_000n,
    destinationRecipient: recipient,
    timestamp: 1000,
  });
  assert.equal(intent.sourceChainId, 42161);
  assert.equal(intent.destinationChainId, KITE_TESTNET_CHAIN_ID);
});
