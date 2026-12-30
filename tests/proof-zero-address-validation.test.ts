import assert from 'node:assert/strict';
import test from 'node:test';
import { isProofRecord, proofRecordErrors } from '../src/lib/proof-schema.js';
import { validateReceiptEvidence } from '../src/lib/receipt-exporter.js';
import type { PaymentProofRecord } from '../src/types/proof.js';

const address = '0x' + '11'.repeat(20);
const zeroAddress = '0x' + '00'.repeat(20);
const proof: PaymentProofRecord = {
  id: 'proof-zero-address', timestamp: '2026-12-01T00:00:00Z', serviceName: 'weather',
  serviceDisplayName: 'Weather', endpointPath: '/', httpMethod: 'GET', network: 'eip155:2368',
  tokenSymbol: 'pieUSD', tokenAddress: address, amountFormatted: '1 pieUSD', amountRaw: '1000',
  payerAddress: address, payToAddress: address, status: 'simulated', responseStatus: 200,
};

test('proof records reject zero token, payer and pay-to addresses', () => {
  assert.equal(isProofRecord(proof), true);
  for (const field of ['tokenAddress', 'payerAddress', 'payToAddress'] as const) {
    const invalid = { ...proof, [field]: zeroAddress };
    assert.equal(isProofRecord(invalid), false, field);
    assert.ok(proofRecordErrors(invalid).includes(`Invalid ${field}`), field);
    assert.throws(() => validateReceiptEvidence(invalid), /Invalid/, field);
  }
});

test('nonzero addresses in any letter case remain valid', () => {
  const upper = '0x' + 'AB'.repeat(20);
  assert.deepEqual(proofRecordErrors({ ...proof, tokenAddress: upper, payerAddress: upper, payToAddress: upper }), []);
});
