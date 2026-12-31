import assert from 'node:assert/strict';
import test from 'node:test';
import type { Hex } from 'viem';
import { evaluateDataAttestation, type DataAttestationRecord } from '../src/lib/data-attestation-anchor.ts';

const record: DataAttestationRecord = {
  datasetId: 'ds_base_fee_type',
  provider: '0x1234567890123456789012345678901234567890',
  contentMerkleRoot: `0x${'aa'.repeat(32)}` as Hex,
  recordCount: 100,
  qualityScoreBps: 8000,
  schemaVersion: '1.0.0',
  timestamp: 1000,
  attestationNonce: `0x${'bb'.repeat(32)}` as Hex,
};

const invalidBaseFeeInputs: readonly unknown[] = [500, '500', Number.NaN, {}, true];

test('non-bigint base fees are rejected without throwing', () => {
  for (const baseFeeUnits of invalidBaseFeeInputs) {
    const label = String(baseFeeUnits);
    const result = evaluateDataAttestation(
      record,
      baseFeeUnits as bigint,
      () => true,
    );
    assert.equal(result.isValid, false, label);
    assert.equal(result.computedFeeUnits, 0n, label);
    assert.equal(result.qualityTier, 'unverified', label);
    assert.match(result.rejectionReason ?? '', /base fee/i, label);
  }
});

test('positive bigint base fees continue to price verified attestations', () => {
  const result = evaluateDataAttestation(record, 1000n, () => true);
  assert.equal(result.isValid, true);
  assert.equal(result.computedFeeUnits, 800n);
  assert.equal(result.qualityTier, 'gold');
});
