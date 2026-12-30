/**
 * Cross-Chain Payment Receipt Prover
 * Validates cryptographic receipts, transaction proofs, and multi-network settlement states.
 */

export interface PaymentReceipt {
  chainId: number;
  txHash: string;
  blockNumber: number;
  payer: string;
  recipient: string;
  amount: bigint;
  tokenAddress: string;
  timestamp: number;
}

export interface VerificationResult {
  isValid: boolean;
  receiptId: string;
  chainId: number;
  settlementAgeSeconds: number;
  reason?: string;
}

/** Implement with an authenticated chain RPC and finalized transaction/log lookup. */
export interface TrustedReceiptReader {
  readConfirmedReceipt(receipt: PaymentReceipt): Promise<PaymentReceipt | null>;
}

/** claim must atomically persist the ID and return false if already claimed. */
export interface ReceiptReplayStore {
  claim(receiptId: string): Promise<boolean>;
}

const TX_HASH_PATTERN = /^0x[0-9a-fA-F]{64}$/;
const ZERO_TX_HASH_PATTERN = /^0x0{64}$/i;
const EVM_ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const ZERO_ADDRESS_PATTERN = /^0x0{40}$/i;

function isValidNonZeroTxHash(value: unknown): value is string {
  return typeof value === 'string' && TX_HASH_PATTERN.test(value) && !ZERO_TX_HASH_PATTERN.test(value);
}

function isValidNonZeroAddress(value: unknown): value is string {
  return typeof value === 'string' && EVM_ADDRESS_PATTERN.test(value) && !ZERO_ADDRESS_PATTERN.test(value);
}

function sameCaseInsensitiveText(a: unknown, b: unknown): boolean {
  return typeof a === 'string' && typeof b === 'string' &&
    a.toLowerCase() === b.toLowerCase();
}

function matchesConfirmedReceipt(confirmed: PaymentReceipt | null, receipt: PaymentReceipt): boolean {
  if (!confirmed || typeof confirmed !== 'object' ||
      typeof confirmed.chainId !== 'number' ||
      !isValidNonZeroTxHash(confirmed.txHash) ||
      !isValidNonZeroAddress(confirmed.payer) ||
      !isValidNonZeroAddress(confirmed.recipient) ||
      !isValidNonZeroAddress(confirmed.tokenAddress) ||
      typeof confirmed.blockNumber !== 'number' ||
      typeof confirmed.timestamp !== 'number' ||
      typeof confirmed.amount !== 'bigint') {
    return false;
  }
  return confirmed.chainId === receipt.chainId &&
    sameCaseInsensitiveText(confirmed.txHash, receipt.txHash) &&
    confirmed.blockNumber === receipt.blockNumber &&
    confirmed.timestamp === receipt.timestamp &&
    sameCaseInsensitiveText(confirmed.payer, receipt.payer) &&
    sameCaseInsensitiveText(confirmed.recipient, receipt.recipient) &&
    sameCaseInsensitiveText(confirmed.tokenAddress, receipt.tokenAddress) &&
    confirmed.amount === receipt.amount;
}

export class CrossChainReceiptProver {
  constructor(
    private readonly reader: TrustedReceiptReader,
    private readonly replayStore: ReceiptReplayStore
  ) {}

  public generateReceiptId(receipt: PaymentReceipt): string {
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) {
      return ':';
    }
    const txHash = typeof receipt.txHash === 'string' ? receipt.txHash.toLowerCase() : '';
    return `${receipt.chainId}:${txHash}`;
  }

  public async verifyReceipt(
    receipt: PaymentReceipt,
    supportedChains: number[],
    maxAgeSeconds: number = 86400,
    nowSeconds?: number
  ): Promise<VerificationResult> {
    if (!receipt || typeof receipt !== 'object' || Array.isArray(receipt)) {
      return {
        isValid: false,
        receiptId: ':',
        chainId: 0,
        settlementAgeSeconds: 0,
        reason: 'Invalid receipt payload',
      };
    }

    // await 前固定声明，防止回查时把旧重放 ID 与被改写的付款内容混用。
    receipt = { ...receipt };
    const receiptId = this.generateReceiptId(receipt);
    const now = nowSeconds ?? Math.floor(Date.now() / 1000);

    if (!Number.isSafeInteger(receipt.chainId) || receipt.chainId <= 0 ||
        !Array.isArray(supportedChains) || !supportedChains.includes(receipt.chainId)) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: 0,
        reason: `Unsupported chain ID: ${receipt.chainId}`,
      };
    }

    if (!isValidNonZeroTxHash(receipt.txHash)) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: 0,
        reason: 'Invalid transaction hash format',
      };
    }

    if (!isValidNonZeroAddress(receipt.payer) ||
        !isValidNonZeroAddress(receipt.recipient) ||
        !isValidNonZeroAddress(receipt.tokenAddress)) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: 0,
        reason: 'Invalid payer, recipient, or token address',
      };
    }

    if (typeof receipt.amount !== 'bigint' || receipt.amount <= 0n) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: 0,
        reason: 'Payment amount must be greater than zero',
      };
    }

    if (!Number.isFinite(maxAgeSeconds) || maxAgeSeconds < 0) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: 0,
        reason: 'Receipt age limit is invalid',
      };
    }

    if (!Number.isSafeInteger(now) || now < 0) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: 0,
        reason: 'Verification clock is invalid',
      };
    }

    const age = now - receipt.timestamp;
    if (!Number.isSafeInteger(receipt.blockNumber) || receipt.blockNumber < 0 ||
      !Number.isSafeInteger(receipt.timestamp) || receipt.timestamp < 0 ||
      age < 0 || age > maxAgeSeconds) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: age,
        reason: 'Receipt timestamp or age is invalid',
      };
    }

    let confirmed: PaymentReceipt | null = null;
    try {
      confirmed = await this.reader?.readConfirmedReceipt({ ...receipt });
    } catch {
      // A failed chain query cannot establish settlement.
    }
    // A malformed trusted-reader response is not a matching confirmation.
    if (!matchesConfirmedReceipt(confirmed, receipt)) {
      return {
        isValid: false,
        receiptId,
        chainId: receipt.chainId,
        settlementAgeSeconds: age,
        reason: 'No matching confirmed on-chain payment',
      };
    }

    let claimed = false;
    try {
      claimed = await this.replayStore?.claim(receiptId) === true;
    } catch {
      // A failed replay store cannot establish uniqueness.
    }
    if (!claimed) {
      return {
        isValid: false, receiptId, chainId: receipt.chainId,
        settlementAgeSeconds: age, reason: 'Duplicate receipt or replay store unavailable',
      };
    }
    return {
      isValid: true,
      receiptId,
      chainId: receipt.chainId,
      settlementAgeSeconds: age,
    };
  }
}
