import assert from 'node:assert/strict';
import test from 'node:test';
import {
  combineMerklePair,
  computeReceiptMerkleRoot,
  createSettlementBundle,
  generateReceiptProof,
  hashReceipt,
  verifyReceiptInclusionProof,
  type BundledReceipt,
  type ReceiptInclusionProof,
} from '../src/lib/batch-settlement-bundler.js';

const TOKEN = '0x1111111111111111111111111111111111111111' as `0x${string}`;
const PAYER = '0xAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' as `0x${string}`;
const RECIPIENT = '0xBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB' as `0x${string}`;

function makeReceipt(receiptId: string, nonceByte: string, amount = 100n): BundledReceipt {
  return {
    receiptId,
    payer: PAYER,
    recipient: RECIPIENT,
    tokenAddress: TOKEN,
    amount,
    nonce: `0x${nonceByte.repeat(32)}` as `0x${string}`,
    signature: `0x${'ab'.repeat(32)}` as `0x${string}`,
    timestamp: 1700000000000,
  };
}

function toUpperHex(value: `0x${string}`): `0x${string}` {
  return `0x${value.slice(2).toUpperCase()}` as `0x${string}`;
}

test('combineMerklePair and computeReceiptMerkleRoot canonicalize hex casing', () => {
  const hashA = `0x${'aa'.repeat(32)}` as `0x${string}`;
  const hashB = `0x${'bb'.repeat(32)}` as `0x${string}`;
  const mixedA = `0x${'aA'.repeat(32)}` as `0x${string}`;
  const upperB = toUpperHex(hashB);

  assert.equal(combineMerklePair(hashA, hashB), combineMerklePair(mixedA, upperB));
  assert.equal(combineMerklePair(hashB, hashA), combineMerklePair(upperB, mixedA));

  // Single-leaf and multi-leaf roots both normalize input hash casing.
  assert.equal(computeReceiptMerkleRoot([hashA]), computeReceiptMerkleRoot([toUpperHex(hashA)]));
  assert.equal(
    computeReceiptMerkleRoot([hashA, hashB]),
    computeReceiptMerkleRoot([mixedA, upperB])
  );
  assert.equal(computeReceiptMerkleRoot([hashA]), hashA.toLowerCase());
});

test('verifyReceiptInclusionProof accepts uppercase and mixed-case serialized hashes', () => {
  const bundle = createSettlementBundle({
    bundleId: 'case-canonical-bundle',
    tokenAddress: TOKEN,
    receipts: [
      makeReceipt('r1', '01', 10n),
      makeReceipt('r2', '02', 20n),
      makeReceipt('r3', '03', 30n),
    ],
    verifyReceiptAuthorization: () => true,
  });

  const proof = generateReceiptProof('r2', bundle);
  const uppercaseProof: ReceiptInclusionProof = {
    ...proof,
    receiptHash: toUpperHex(proof.receiptHash),
    auditPath: proof.auditPath.map((sibling) => toUpperHex(sibling)),
    merkleRoot: toUpperHex(proof.merkleRoot),
  };

  assert.equal(verifyReceiptInclusionProof(uppercaseProof, toUpperHex(bundle.merkleRoot)), true);
  assert.equal(verifyReceiptInclusionProof(uppercaseProof, bundle.merkleRoot), true);
});

test('verifyReceiptInclusionProof rejects out-of-range or malformed leafIndex values', () => {
  const singleBundle = createSettlementBundle({
    bundleId: 'single-leaf-bounds',
    tokenAddress: TOKEN,
    receipts: [makeReceipt('only', '01', 10n)],
    verifyReceiptAuthorization: () => true,
  });
  const singleProof = generateReceiptProof('only', singleBundle);
  assert.equal(singleProof.auditPath.length, 0);
  assert.equal(verifyReceiptInclusionProof(singleProof, singleBundle.merkleRoot), true);
  assert.equal(verifyReceiptInclusionProof({ ...singleProof, leafIndex: 1 }, singleBundle.merkleRoot), false);

  const multiBundle = createSettlementBundle({
    bundleId: 'multi-leaf-bounds',
    tokenAddress: TOKEN,
    receipts: [
      makeReceipt('r1', '01', 10n),
      makeReceipt('r2', '02', 20n),
      makeReceipt('r3', '03', 30n),
      makeReceipt('r4', '04', 40n),
    ],
    verifyReceiptAuthorization: () => true,
  });
  const multiProof = generateReceiptProof('r2', multiBundle);
  assert.equal(multiProof.auditPath.length, 2);

  for (const invalidIndex of [-1, Number.NaN, Number.POSITIVE_INFINITY, 1.5, '0', 4]) {
    let result = true;
    assert.doesNotThrow(() => {
      result = verifyReceiptInclusionProof(
        { ...multiProof, leafIndex: invalidIndex as unknown as number },
        multiBundle.merkleRoot
      );
    });
    assert.equal(result, false, `Expected leafIndex=${String(invalidIndex)} to be rejected`);
  }
});

test('hashReceipt and verifyReceiptInclusionProof reject non-bigint amounts, invalid timestamps, and bare 0x fields', () => {
  const base = makeReceipt('strict-receipt', '05', 25n);
  const bundle = createSettlementBundle({
    bundleId: 'strict-hash-bundle',
    tokenAddress: TOKEN,
    receipts: [base],
    verifyReceiptAuthorization: () => true,
  });
  const proof = generateReceiptProof(base.receiptId, bundle);

  assert.throws(
    () => hashReceipt({ ...base, amount: '25' as unknown as bigint }),
    /Payment amount must be strictly positive/
  );
  assert.throws(() => hashReceipt({ ...base, nonce: '0x' as `0x${string}` }), /Invalid receipt nonce/);
  assert.throws(() => hashReceipt({ ...base, signature: '0x' as `0x${string}` }), /Invalid receipt signature/);
  assert.throws(() => hashReceipt({ ...base, timestamp: -1 }), /Invalid receipt timestamp/);
  assert.throws(() => hashReceipt({ ...base, timestamp: Number.NaN }), /Invalid receipt timestamp/);
  assert.throws(() => hashReceipt({ ...base, timestamp: 1.5 }), /Invalid receipt timestamp/);
  assert.throws(() => hashReceipt(null as unknown as BundledReceipt), /Invalid receipt payload/);

  assert.equal(
    verifyReceiptInclusionProof(
      { ...proof, receipt: { ...base, amount: '25' as unknown as bigint } },
      bundle.merkleRoot
    ),
    false
  );
  assert.equal(
    verifyReceiptInclusionProof(
      { ...proof, receipt: { ...base, timestamp: -1 } },
      bundle.merkleRoot
    ),
    false
  );
});
