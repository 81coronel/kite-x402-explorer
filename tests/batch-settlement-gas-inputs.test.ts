import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAmortizedGasSavings } from '../src/lib/batch-settlement-bundler.js';

test('amortized gas savings reject negative or fractional counts', () => {
  for (const [receipts, transfers] of [
    [-1, 0], [1, -1], [1.5, 0], [0, 0.5], [Number.NaN, 0], [Number.POSITIVE_INFINITY, 1],
  ]) {
    assert.throws(
      () => computeAmortizedGasSavings(receipts, transfers),
      RangeError,
      `receiptCount=${String(receipts)} netTransferCount=${String(transfers)}`
    );
  }
});

test('amortized gas savings reject negative gas parameters', () => {
  assert.throws(() => computeAmortizedGasSavings(1, 1, -1n, 65000n), RangeError);
  assert.throws(() => computeAmortizedGasSavings(1, 1, 21000n, -1n), RangeError);
});

test('valid zero-count calls stay non-negative and monotonic with receipt count', () => {
  const zero = computeAmortizedGasSavings(0, 0);
  assert.equal(zero.individualTxEstimatedGas, 0n);
  assert.equal(zero.gasSavedWei, 0n);
  assert.equal(zero.savingsPercentage, 0);

  const many = computeAmortizedGasSavings(100, 5);
  const fewer = computeAmortizedGasSavings(10, 5);
  assert.ok(many.individualTxEstimatedGas > fewer.individualTxEstimatedGas);
  assert.ok(many.gasSavedWei >= fewer.gasSavedWei);
});
