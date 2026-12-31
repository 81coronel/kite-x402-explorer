import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MULTICALL3_ADDRESS,
  formatMulticall3Batch,
  type MulticallCall3,
} from '../src/lib/multicall-health-aggregator.js';

const call: MulticallCall3 = {
  target: '0x1111111111111111111111111111111111111111',
  allowFailure: true,
  callData: '0x18160ddd',
};

test('multicall batch keeps valid aggregate3 calls', () => {
  const batch = formatMulticall3Batch([call, { ...call, allowFailure: false, callData: '0x' }]);
  assert.equal(batch.multicallAddress, MULTICALL3_ADDRESS);
  assert.equal(batch.callCount, 2);
  assert.equal(batch.payloadDescription, 'Multicall3 aggregate3 batch of 2 contract calls');
  assert.equal(formatMulticall3Batch([]).callCount, 0);
});

test('multicall batch rejects non-array inputs', () => {
  for (const calls of [undefined, null, {}, 'calls']) {
    assert.throws(() => formatMulticall3Batch(calls as unknown as MulticallCall3[]), TypeError);
  }
});

test('multicall batch rejects malformed calls instead of describing an invalid batch', () => {
  const base: MulticallCall3 = { ...call };
  const invalidCalls: unknown[] = [
    null,
    [],
    'call',
    { ...base, target: '0x1234' },
    { ...base, target: '1111111111111111111111111111111111111111' },
    { ...base, allowFailure: 'true' },
    { ...base, callData: '18160ddd' },
    { ...base, callData: '0x123' },
    { ...base, callData: '0xzz' },
  ];
  for (const invalid of invalidCalls) {
    assert.throws(
      () => formatMulticall3Batch([invalid as MulticallCall3]),
      (error: unknown) => error instanceof RangeError || error instanceof TypeError,
    );
  }
});
