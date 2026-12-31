import type { PaymentProofRecord, ProofSource, VerifiablePaymentReceipt } from '../types/proof.js';
import { KITE_CHAINS } from '../types/kite.js';
import { keccak256, toHex } from 'viem';
import { redactProof } from './proof-privacy.js';
import { proofRecordErrors } from './proof-schema.js';

function isPlainObject(value: unknown): value is Record<string, any> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function computeReceiptDigest(proof: Pick<PaymentProofRecord, 'id' | 'network' | 'payerAddress' | 'payToAddress' | 'amountRaw' | 'txHash'>): `0x${string}` {
  return keccak256(
    toHex(
      `${proof.id}:${proof.network}:${proof.payerAddress}:${proof.payToAddress}:${proof.amountRaw}:${proof.txHash || 'none'}`
    )
  );
}

function receiptSource(proof: PaymentProofRecord): ProofSource {
  if (proof.source !== undefined) return proof.source;
  if (proof.status === 'simulated') return 'simulation';
  if (proof.status === 'settled') return 'reported';
  // A failed attempt can come from either path, even if it includes a transaction hash.
  return 'unverified';
}

function receiptEvidenceErrors(value: unknown): string[] {
  const errors = proofRecordErrors(value);
  if (errors.length > 0) return errors;
  const proof = value as PaymentProofRecord;
  const source = receiptSource(proof);
  if (proof.status === 'simulated' && source !== 'simulation') {
    errors.push('A simulated status requires a simulation source');
  }
  if (proof.status === 'simulated' && (proof.responseStatus < 200 || proof.responseStatus >= 300)) {
    errors.push('A successful simulation requires a successful HTTP response');
  }
  if (proof.status === 'settled') {
    if (source !== 'reported') errors.push('A simulation or unverified source cannot report settlement');
    if (proof.responseStatus < 200 || proof.responseStatus >= 300) {
      errors.push('A reported settlement requires a successful HTTP response');
    }
  }
  if (proof.status === 'aborted_502') {
    // Older receipt imports stored a generic error status for an upstream abort.
    const validResponse = source === 'simulation' ? proof.responseStatus === 502 : proof.responseStatus >= 400;
    if (!validResponse) errors.push('The HTTP response does not match the reported 502 abort');
  }
  if (proof.txHash) {
    if (source === 'simulation' || proof.status === 'expired_sig') {
      errors.push('This receipt source or status cannot include a transaction hash');
    }
    if (/^0x0{64}$/.test(proof.txHash)) errors.push('A transaction hash must be nonzero');
  }
  return errors;
}

export function validateReceiptEvidence(proof: PaymentProofRecord): ProofSource {
  const errors = receiptEvidenceErrors(proof);
  if (errors.length > 0) throw new Error(errors.join('. '));
  return receiptSource(proof);
}

/**
 * Builds a standardized, verifiable JSON receipt for an x402 payment proof record.
 */
export function buildVerifiableReceipt(record: PaymentProofRecord): VerifiablePaymentReceipt {
  // 未知网络不能借用 Kite 测试网名称、浏览器或 facilitator 生成误导性回执。
  if (!isPlainObject(record) || typeof record.network !== 'string' || !Object.prototype.hasOwnProperty.call(KITE_CHAINS, record.network)) {
    throw new Error('Unsupported receipt network');
  }
  const source = validateReceiptEvidence(record);
  const proof = redactProof(record);
  const chainConfig = KITE_CHAINS[proof.network];

  return {
    $schema: 'https://gokite.ai/schemas/x402-receipt-v1.json',
    receiptId: proof.id,
    timestamp: proof.timestamp,
    protocol: {
      standard: 'x402 Micropayments Protocol',
      version: 2,
      specificationUrl: 'https://github.com/gokite-ai/kite-x402-services',
    },
    service: {
      name: proof.serviceName,
      displayName: proof.serviceDisplayName,
      endpoint: proof.endpointPath,
      method: proof.httpMethod,
      responseStatus: proof.responseStatus,
    },
    payment: {
      network: proof.network,
      chainName: chainConfig.name === 'testnet' ? 'Kite Testnet' : 'Kite Mainnet',
      tokenSymbol: proof.tokenSymbol,
      assetContract: proof.tokenAddress,
      amountFormatted: proof.amountFormatted,
      amountRaw: proof.amountRaw,
      payer: proof.payerAddress,
      payTo: proof.payToAddress,
      authorization: {
        nonce: proof.eip3009Details?.nonce || '0x0',
        validAfter: proof.eip3009Details?.validAfter ?? 0,
        validBefore: proof.eip3009Details?.validBefore ?? 0,
      },
      settlement: {
        settled: proof.status === 'settled',
        status: proof.status,
        txHash: proof.txHash,
        explorerUrl: proof.txHash ? `${chainConfig.explorerUrl}/tx/${proof.txHash}` : undefined,
        facilitator: chainConfig.facilitatorUrl,
      },
    },
    verification: {
      source,
      clientVerified: false,
      guaranteeNote:
        source === 'simulation'
          ? 'This record describes a local simulation.'
          : source === 'unverified'
          ? 'The origin of this unsuccessful attempt is unverified. It provides no evidence of settlement.'
          : proof.status === 'settled'
          ? 'This record reports settlement. Verify the transaction independently on-chain.'
          : 'This record does not verify an on-chain settlement or final token balance.',
      // Content fingerprint for comparison, not an authenticated settlement proof.
      receiptDigest: computeReceiptDigest(proof),
    },
  };
}

const csvHeaders = ['serviceName', 'network', 'tokenSymbol', 'amountRaw', 'status',
  'txHash', 'payerAddress', 'payToAddress', 'timestamp', 'source', 'id', 'httpMethod', 'endpointPath', 'tokenAddress', 'responseStatus'] as const;

function csvCell(value: string): string {
  // A quoted CSV field can still execute as a formula in spreadsheet software.
  const safe = /^[\s\x00-\x1f]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function serializeReceiptsCsv(items: PaymentProofRecord[]): string {
  const rows = items.map((item) => {
    const source = validateReceiptEvidence(item);
    const evidence = { ...redactProof(item), source };
    return csvHeaders.map((key) => csvCell(String(evidence[key] ?? ''))).join(',');
  });
  return [csvHeaders.join(','), ...rows].join('\r\n') + '\r\n';
}

export function downloadBatchReceiptsAsCsv(proofs: PaymentProofRecord[]): void {
  if (!proofs.length) return;
  // A UTF-8 BOM lets spreadsheet apps detect non-ASCII service names.
  downloadBlob(new Blob(['\uFEFF', serializeReceiptsCsv(proofs)], { type: 'text/csv;charset=utf-8' }),
    `kite-x402-audit-proofs-${new Date().toISOString().slice(0, 10)}.csv`);
}

/** Starts a file download; the object URL stays alive until the browser begins it. */
function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Downloads a single verifiable receipt as a .json file.
 */
export function downloadReceiptAsJson(proof: PaymentProofRecord): void {
  const receipt = buildVerifiableReceipt(proof);
  const jsonStr = JSON.stringify(receipt, null, 2);
  downloadBlob(new Blob([jsonStr], { type: 'application/json' }),
    `x402-receipt-${proof.serviceName}-${proof.id.slice(-6)}.json`);
}

/**
 * Downloads all proof records as a consolidated verifiable audit log.
 */
export function downloadBatchReceiptsAsJson(proofs: PaymentProofRecord[]): void {
  const batch = proofs.map(buildVerifiableReceipt);
  const jsonStr = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: batch.length,
      receipts: batch,
    },
    null,
    2
  );
  downloadBlob(new Blob([jsonStr], { type: 'application/json' }),
    `kite-x402-audit-proofs-${new Date().toISOString().slice(0, 10)}.json`);
}

/**
 * Copies verifiable receipt JSON to user clipboard.
 */
export async function copyReceiptJson(proof: PaymentProofRecord): Promise<boolean> {
  const receipt = buildVerifiableReceipt(proof);
  const jsonStr = JSON.stringify(receipt, null, 2);
  try {
    await navigator.clipboard.writeText(jsonStr);
    return true;
  } catch (err) {
    console.error('Failed to copy receipt to clipboard', err);
    return false;
  }
}

export interface ReceiptValidationResult {
  valid: boolean;
  errors: string[];
  proofRecord?: PaymentProofRecord;
}

/**
 * Validates and converts an imported verifiable JSON receipt into a PaymentProofRecord.
 */
export function parseAndValidateReceipt(rawJson: unknown): ReceiptValidationResult {
  if (!isPlainObject(rawJson))
    return { valid: false, errors: ['Expected a receipt object'] };
  const r = rawJson;
  if (r.verification !== undefined && !isPlainObject(r.verification))
    return { valid: false, errors: ['Invalid receipt verification metadata'] };
  const expectedDigest = r.verification?.receiptDigest;
  let candidate = r;
  const isEnvelope =
    Object.hasOwn(r, '$schema') ||
    Object.hasOwn(r, 'protocol') ||
    Object.hasOwn(r, 'payment') ||
    Object.hasOwn(r, 'service');
  if (isEnvelope) {
    if (r.$schema !== 'https://gokite.ai/schemas/x402-receipt-v1.json' ||
        !isPlainObject(r.protocol) || r.protocol.version !== 2 ||
        !isPlainObject(r.service) || !isPlainObject(r.payment))
      return { valid: false, errors: ['Unsupported or incomplete receipt schema'] };
    const p = r.payment;
    const s = r.service;
    const settlement = p.settlement;
    if (!isPlainObject(settlement) || typeof settlement.settled !== 'boolean' || !isPlainObject(p.authorization))
      return { valid: false, errors: ['Missing settlement or authorization metadata'] };
    if (settlement.settled !== (settlement.status === 'settled' && Boolean(settlement.txHash)))
      return { valid: false, errors: ['Inconsistent reported settlement status'] };
    if (typeof p.network === 'string' && Object.prototype.hasOwnProperty.call(KITE_CHAINS, p.network)) {
      const chainConfig = KITE_CHAINS[p.network];
      const expectedChainName = chainConfig.name === 'testnet' ? 'Kite Testnet' : 'Kite Mainnet';
      if (p.chainName !== undefined && p.chainName !== expectedChainName)
        return { valid: false, errors: ['Receipt chainName does not match payment network'] };
      if (settlement.facilitator !== undefined && settlement.facilitator !== chainConfig.facilitatorUrl)
        return { valid: false, errors: ['Receipt facilitator URL does not match payment network'] };
      if (settlement.explorerUrl !== undefined) {
        const expectedExplorerUrl =
          typeof settlement.txHash === 'string' && settlement.txHash.length > 0
            ? `${chainConfig.explorerUrl}/tx/${settlement.txHash}`
            : undefined;
        if (settlement.explorerUrl !== expectedExplorerUrl)
          return { valid: false, errors: ['Receipt explorerUrl does not match settlement transaction'] };
      }
    }
    const auth = p.authorization;
    // The exporter uses 0x0 only when there is no authorization to import.
    // Do not discard explicit authorization evidence on that path.
    if (auth.nonce === '0x0' && (
      auth.from !== undefined || auth.to !== undefined || auth.value !== undefined ||
      (auth.validAfter !== undefined && auth.validAfter !== 0) ||
      (auth.validBefore !== undefined && auth.validBefore !== 0) ||
      auth.v !== undefined || auth.r !== undefined || auth.s !== undefined
    )) {
      return { valid: false, errors: ['Authorization placeholder cannot include authorization claims, a validity window or signature fields'] };
    }
    const legacyResponseStatus = settlement.status === 'aborted_502' ? 502
      : settlement.settled || settlement.status === 'simulated' ? 200 : 400;
    candidate = {
      id: r.receiptId, timestamp: r.timestamp, serviceName: s.name, serviceDisplayName: s.displayName,
      endpointPath: s.endpoint, httpMethod: s.method, network: p.network, tokenSymbol: p.tokenSymbol,
      tokenAddress: p.assetContract, amountFormatted: p.amountFormatted, amountRaw: p.amountRaw,
      payerAddress: p.payer, payToAddress: p.payTo, status: settlement.status, txHash: settlement.txHash,
      responseStatus: s.responseStatus === undefined ? legacyResponseStatus : s.responseStatus,
      ...(auth.nonce !== '0x0' ? { eip3009Details: {
        // Preserve explicit claims for proofRecordErrors to compare against the payment.
        from: auth.from === undefined ? p.payer : auth.from,
        to: auth.to === undefined ? p.payTo : auth.to,
        value: auth.value === undefined ? p.amountRaw : auth.value,
        nonce: auth.nonce,
        validAfter: auth.validAfter, validBefore: auth.validBefore,
        v: auth.v, r: auth.r, s: auth.s,
      } } : {}),
    };
  }
  return validateImportedProof(candidate, [r, r.verification, r.settlement, r.payment?.settlement], expectedDigest);
}

// Compare duplicate claims before redaction removes fields outside the storage format.
function validateImportedProof(
  candidate: Record<string, unknown>,
  claims: unknown[],
  expectedDigest: unknown,
): ReceiptValidationResult {
  let source: unknown;
  let simulated: boolean | undefined;
  const settled = candidate.status === 'settled';
  for (const claim of claims) {
    if (claim === undefined) continue;
    if (!isPlainObject(claim)) return { valid: false, errors: ['Invalid settlement metadata'] };
    if (claim.clientVerified !== undefined && claim.clientVerified !== false)
      return { valid: false, errors: ['Imported receipts cannot claim client verification'] };
    if ((claim.status !== undefined && claim.status !== candidate.status) ||
        (claim.txHash !== undefined && claim.txHash !== candidate.txHash) ||
        (claim.settled !== undefined && claim.settled !== settled) ||
        (claim.settledOnChain !== undefined && claim.settledOnChain !== settled)) {
      return { valid: false, errors: ['Inconsistent settlement evidence'] };
    }
    if (claim.source !== undefined) {
      if (source !== undefined && claim.source !== source)
        return { valid: false, errors: ['Conflicting receipt sources'] };
      source = claim.source;
    }
    if (claim.simulated !== undefined) {
      if (typeof claim.simulated !== 'boolean' || (simulated !== undefined && claim.simulated !== simulated))
        return { valid: false, errors: ['Conflicting simulation evidence'] };
      simulated = claim.simulated;
    }
  }
  if (source === undefined && simulated) source = 'simulation';
  const record = { ...candidate, source };
  const errors = receiptEvidenceErrors(record);
  if (errors.length) return { valid: false, errors };
  const proof = record as PaymentProofRecord;
  const resolved = receiptSource(proof);
  if (simulated !== undefined && simulated !== (resolved === 'simulation'))
    return { valid: false, errors: ['Conflicting simulation evidence'] };
  if (expectedDigest !== undefined) {
    const computed = computeReceiptDigest(proof);
    if (typeof expectedDigest !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(expectedDigest) ||
        expectedDigest.toLowerCase() !== computed.toLowerCase()) {
      return { valid: false, errors: ['Receipt digest does not match payment fields'] };
    }
  }
  return { valid: true, errors: [], proofRecord: { ...redactProof(proof), source: resolved } };
}
