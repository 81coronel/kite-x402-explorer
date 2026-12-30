import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentInvoiceGenerator, type CreateInvoiceParams } from '../src/lib/agent-invoice-generator.js';

const baseParams = (): CreateInvoiceParams => ({
  issuerAgent: 'issuer',
  payerAgent: 'payer',
  recipientAddress: 'recipient',
  network: 'eip155:2368',
  items: [{ id: 'item', description: 'tool call', quantity: 1, unitPriceAtomic: 10n }],
});

test('line item amounts must be zero-or-positive bigint values', () => {
  for (const unitPriceAtomic of [10, '10', 10.5, null, undefined]) {
    const generator = new AgentInvoiceGenerator();
    const params = baseParams();
    params.items[0].unitPriceAtomic = unitPriceAtomic as unknown as bigint;
    assert.throws(() => generator.createInvoice(params), /unit price/i);
    assert.deepEqual(generator.listByAgent('payer'), []);
  }
  for (const quantity of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '2']) {
    const generator = new AgentInvoiceGenerator();
    const params = baseParams();
    params.items[0].quantity = quantity as unknown as number;
    assert.throws(() => generator.createInvoice(params), /Quantity/i);
  }
});

test('discount must be a non-negative bigint within the subtotal', () => {
  for (const discountAtomic of [10, '10', -1n, 11n]) {
    const generator = new AgentInvoiceGenerator();
    assert.throws(
      () => generator.createInvoice({ ...baseParams(), discountAtomic: discountAtomic as unknown as bigint }),
      /Discount/i
    );
  }
});

test('malformed invoice metadata is rejected instead of throwing a TypeError', () => {
  const generator = new AgentInvoiceGenerator();
  assert.throws(() => generator.createInvoice(null as unknown as CreateInvoiceParams), /line item/i);
  assert.throws(() => generator.createInvoice({ ...baseParams(), items: null as unknown as CreateInvoiceParams['items'] }), /line item/i);
  assert.throws(() => generator.createInvoice({ ...baseParams(), items: [null as unknown as CreateInvoiceParams['items'][number]] }), /line item/i);
  for (const field of ['issuerAgent', 'payerAgent', 'recipientAddress', 'network'] as const) {
    assert.throws(
      () => generator.createInvoice({ ...baseParams(), [field]: '' }),
      new RegExp(field, 'i')
    );
  }
  assert.throws(() => generator.createInvoice({ ...baseParams(), ttlSeconds: '300' as unknown as number }), /lifetime/i);
});

test('valid invoices still preserve totals, optional currency symbol and fractional lifetimes', () => {
  const generator = new AgentInvoiceGenerator();
  const invoice = generator.createInvoice({
    ...baseParams(),
    items: [{ id: 'item', description: 'tool call', quantity: 3, unitPriceAtomic: 10n }],
    discountAtomic: 5n,
    currencySymbol: 'pieUSD',
    ttlSeconds: 0.5,
  });
  assert.equal(invoice.subtotalAtomic, 30n);
  assert.equal(invoice.discountAtomic, 5n);
  assert.equal(invoice.totalAmountAtomic, 25n);
  assert.equal(invoice.currencySymbol, 'pieUSD');
  assert.equal(invoice.expiresAt - invoice.createdAt, 500);
});
