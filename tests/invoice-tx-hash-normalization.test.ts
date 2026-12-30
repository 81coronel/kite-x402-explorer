import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentInvoiceGenerator } from '../src/lib/agent-invoice-generator.js';

const A = `0x${'11'.repeat(20)}` as const;
const B = `0x${'22'.repeat(20)}` as const;
const TX = `0x${'ab'.repeat(32)}`;

function createInvoice(engine: AgentInvoiceGenerator) {
  return engine.createInvoice({
    issuerAgent: B,
    payerAgent: A,
    recipientAddress: B,
    network: 'eip155:2368',
    items: [{ id: 'item', description: 'tool', quantity: 1, unitPriceAtomic: 10n }],
  });
}

test('a padded copy of a settled transaction hash cannot settle a second invoice', () => {
  const engine = new AgentInvoiceGenerator();
  const first = createInvoice(engine);
  const second = createInvoice(engine);

  const settled = engine.markSettled(first.invoiceId, `  ${TX}  `, () => true);
  assert.equal(settled.status, 'SETTLED');
  assert.equal(settled.settlementTxHash, TX);
  assert.throws(() => engine.markSettled(second.invoiceId, TX, () => true), /already used/);
  assert.equal(engine.getInvoice(second.invoiceId)?.status, 'ISSUED');
});

test('padding a settled transaction hash cannot settle a second invoice in the other order', () => {
  const engine = new AgentInvoiceGenerator();
  const first = createInvoice(engine);
  const second = createInvoice(engine);

  engine.markSettled(first.invoiceId, TX, () => true);
  assert.throws(() => engine.markSettled(second.invoiceId, ` ${TX}\t`, () => true), /already used/);
  assert.equal(engine.getInvoice(second.invoiceId)?.status, 'ISSUED');
});

test('the verifier receives the same normalized transaction hash that is recorded', () => {
  const engine = new AgentInvoiceGenerator();
  const invoice = createInvoice(engine);
  let verifiedHash: string | undefined;
  const settled = engine.markSettled(invoice.invoiceId, `\t${TX} `, (_invoice, hash) => {
    verifiedHash = hash;
    return true;
  });
  assert.equal(verifiedHash, TX);
  assert.equal(settled.settlementTxHash, TX);
});
