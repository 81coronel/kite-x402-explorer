import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentInvoiceGenerator } from '../src/lib/agent-invoice-generator.js';
import { AgentSubscriptionManager } from '../src/lib/agent-subscription-manager.js';

const PAYER = `0x${'11'.repeat(20)}` as const;
const PROVIDER = `0x${'22'.repeat(20)}` as const;

function createInvoice(engine: AgentInvoiceGenerator) {
  return engine.createInvoice({
    issuerAgent: PROVIDER,
    payerAgent: PAYER,
    recipientAddress: PROVIDER,
    network: 'eip155:2368',
    items: [{ id: 'item', description: 'tool call', quantity: 1, unitPriceAtomic: 10n }],
  });
}

test('invoice settlement normalizes transaction hashes before replay and verifier checks', () => {
  const engine = new AgentInvoiceGenerator();
  const first = createInvoice(engine);
  const second = createInvoice(engine);
  const tx = `0x${'ab'.repeat(32)}`;
  const seen: string[] = [];

  const settled = engine.markSettled(first.invoiceId, `  ${tx}  `, (_invoice, hash) => {
    seen.push(hash);
    return true;
  });
  assert.equal(settled.status, 'SETTLED');
  assert.equal(settled.settlementTxHash, tx);
  assert.deepEqual(seen, [tx]);

  // Case and surrounding whitespace identify the same on-chain transaction.
  assert.throws(
    () => engine.markSettled(second.invoiceId, `\t${tx.toUpperCase()}\n`, () => true),
    /already used/,
  );
  assert.equal(engine.getInvoice(second.invoiceId)?.status, 'ISSUED');
});

test('subscription payments normalize transaction hashes and reject blank hashes', () => {
  const manager = new AgentSubscriptionManager(() => true);
  manager.registerPlan('p', 'Plan', 10n, 'DAILY', 2);

  assert.throws(() => manager.subscribe('agent', 'provider', 'p', '   '), /already used or missing/);
  const sub = manager.subscribe('agent', 'provider', 'p', `  tx-payment  `);
  assert.equal(sub.lastRenewalTxHash, 'tx-payment');

  assert.throws(
    () => manager.subscribe('agent', 'provider', 'p', '\ttx-payment\n'),
    /already used/,
  );
});
