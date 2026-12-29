import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWeightedRevenueShare, type DataContributor } from '../src/lib/dataset-revenue-share.ts';

const contributor = '0x1111111111111111111111111111111111111111' as const;

test('dataset revenue share rejects string token counts and quality scores', () => {
  for (const bad of [
    { acceptedTokensCount: '10', qualityScoreBps: 8000 },
    { acceptedTokensCount: 10, qualityScoreBps: '8000' },
  ]) {
    assert.throws(
      () => calculateWeightedRevenueShare(100n, [{ contributorAddress: contributor, ...bad } as unknown as DataContributor]),
      /invalid/i,
    );
  }
});

test('dataset revenue share rejects boolean contributor fields', () => {
  for (const bad of [
    { acceptedTokensCount: true, qualityScoreBps: 6000 },
    { acceptedTokensCount: 1, qualityScoreBps: true },
  ]) {
    assert.throws(
      () => calculateWeightedRevenueShare(100n, [{ contributorAddress: contributor, ...bad } as unknown as DataContributor]),
      /invalid/i,
    );
  }
});

test('dataset revenue share still accepts numeric provider fields', () => {
  const result = calculateWeightedRevenueShare(100n, [
    { contributorAddress: contributor, acceptedTokensCount: 10, qualityScoreBps: 8000 },
  ]);
  assert.equal(result.totalPayoutWei, 100n);
  assert.equal(result.payouts[0]?.allocatedWei, 100n);
});
