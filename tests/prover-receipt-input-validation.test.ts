import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CrossChainReceiptProver,
  type PaymentReceipt,
  type ReceiptReplayStore,
  type TrustedReceiptReader,
} from '../src/lib/cross-chain-receipt-prover.js';

const ZERO_TX_HASH = `0x${'0'.repeat(64)}`;
const ZERO_ADDRESS = `0x${'0'.repeat(40)}`;

const validReceipt: PaymentReceipt = {
  chainId: 2368,
  txHash: `0x${'a'.repeat(64)}`,
  blockNumber: 123456,
  payer: '0x1111111111111111111111111111111111111111',
  recipient: '0x2222222222222222222222222222222222222222',
  amount: 1_000_000n,
  tokenAddress: '0x3333333333333333333333333333333333333333',
  timestamp: 1000,
};

function createTrackingDeps(readerResult: (r: PaymentReceipt) => PaymentReceipt | null) {
  let reads = 0;
  let claims = 0;
  const claimedIds: string[] = [];
  const reader: TrustedReceiptReader = {
    readConfirmedReceipt: async (r) => {
      reads += 1;
      return readerResult(r);
    },
  };
  const replayStore: ReceiptReplayStore = {
    claim: async (id) => {
      claims += 1;
      claimedIds.push(id);
      return true;
    },
  };
  return {
    reader,
    replayStore,
    getReads: () => reads,
    getClaims: () => claims,
    claimedIds,
  };
}

test('rejects all-zero transaction hashes before querying reader or replay store', async () => {
  const deps = createTrackingDeps((r) => ({ ...r }));
  const prover = new CrossChainReceiptProver(deps.reader, deps.replayStore);
  const result = await prover.verifyReceipt(
    { ...validReceipt, txHash: ZERO_TX_HASH },
    [2368],
    3600,
    1100,
  );
  assert.equal(result.isValid, false);
  assert.equal(result.reason, 'Invalid transaction hash format');
  assert.equal(deps.getReads(), 0);
  assert.equal(deps.getClaims(), 0);
});

test('rejects zero, malformed, and non-string payer, recipient, and token addresses before querying reader', async () => {
  const badAddresses: unknown[] = [
    ZERO_ADDRESS,
    '0x1234',
    `0x${'g'.repeat(40)}`,
    '',
    '  ',
    null,
    undefined,
    42,
    {},
  ];
  const fields: Array<'payer' | 'recipient' | 'tokenAddress'> = [
    'payer',
    'recipient',
    'tokenAddress',
  ];

  for (const field of fields) {
    for (const bad of badAddresses) {
      const deps = createTrackingDeps((r) => ({ ...r }));
      const prover = new CrossChainReceiptProver(deps.reader, deps.replayStore);
      const candidate = { ...validReceipt, [field]: bad } as PaymentReceipt;
      const result = await prover.verifyReceipt(candidate, [2368], 3600, 1100);
      assert.equal(result.isValid, false, `${field}=${String(bad)}`);
      assert.equal(
        result.reason,
        'Invalid payer, recipient, or token address',
        `${field}=${String(bad)}`,
      );
      assert.equal(deps.getReads(), 0, `${field}=${String(bad)}`);
      assert.equal(deps.getClaims(), 0, `${field}=${String(bad)}`);
    }
  }
});

test('rejects non-bigint and non-positive amounts without throwing or querying reader', async () => {
  const throwingAmount = {
    valueOf() {
      throw new Error('unexpected coercion');
    },
  };
  const badAmounts: unknown[] = [
    0n,
    -5n,
    '1000000',
    1_000_000,
    Number.NaN,
    undefined,
    null,
    Symbol('amount'),
    throwingAmount,
  ];

  for (const bad of badAmounts) {
    const deps = createTrackingDeps((r) => ({ ...r }));
    const prover = new CrossChainReceiptProver(deps.reader, deps.replayStore);
    const candidate = { ...validReceipt, amount: bad } as PaymentReceipt;
    const result = await prover.verifyReceipt(candidate, [2368], 3600, 1100);
    assert.equal(result.isValid, false, String(bad));
    assert.equal(result.reason, 'Payment amount must be greater than zero', String(bad));
    assert.equal(deps.getReads(), 0, String(bad));
    assert.equal(deps.getClaims(), 0, String(bad));
  }
});

test('rejects nullish/array receipts and non-positive or fractional chain IDs without throwing', async () => {
  const deps = createTrackingDeps((r) => ({ ...r }));
  const prover = new CrossChainReceiptProver(deps.reader, deps.replayStore);

  for (const badReceipt of [null, undefined, []]) {
    assert.equal(prover.generateReceiptId(badReceipt as unknown as PaymentReceipt), ':');
    const result = await prover.verifyReceipt(
      badReceipt as unknown as PaymentReceipt,
      [2368],
      3600,
      1100,
    );
    assert.equal(result.isValid, false);
    assert.equal(result.reason, 'Invalid receipt payload');
  }

  for (const badChainId of [0, -1, 1.5, Number.NaN]) {
    const result = await prover.verifyReceipt(
      { ...validReceipt, chainId: badChainId },
      [0, -1, 1.5, Number.NaN, 2368],
      3600,
      1100,
    );
    assert.equal(result.isValid, false, String(badChainId));
    assert.equal(result.reason, `Unsupported chain ID: ${badChainId}`, String(badChainId));
  }

  assert.equal(deps.getReads(), 0);
  assert.equal(deps.getClaims(), 0);
});

test('accepts valid mixed-case addresses and positive bigint amounts with canonical lowercase receipt ID', async () => {
  const mixedReceipt: PaymentReceipt = {
    ...validReceipt,
    txHash: `0x${'Ab'.repeat(32)}`,
    payer: '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01',
    recipient: '0x1234567890AbCdEf1234567890AbCdEf12345678',
    tokenAddress: '0x38129cf4CE5E183eFF248F42A7D345Bb1B47621A',
  };
  const deps = createTrackingDeps(() => ({
    ...mixedReceipt,
    txHash: mixedReceipt.txHash.toLowerCase(),
    payer: mixedReceipt.payer.toLowerCase(),
    recipient: mixedReceipt.recipient.toLowerCase(),
    tokenAddress: mixedReceipt.tokenAddress.toLowerCase(),
  }));
  const prover = new CrossChainReceiptProver(deps.reader, deps.replayStore);
  const result = await prover.verifyReceipt(mixedReceipt, [2368], 3600, 1100);
  const expectedId = `2368:${mixedReceipt.txHash.toLowerCase()}`;

  assert.equal(result.isValid, true);
  assert.equal(result.receiptId, expectedId);
  assert.equal(deps.getReads(), 1);
  assert.equal(deps.getClaims(), 1);
  assert.deepEqual(deps.claimedIds, [expectedId]);
});
