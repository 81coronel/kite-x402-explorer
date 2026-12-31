import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSubscription,
  recordSubscriptionUsage,
  validateSubscriptionPlan,
  type SubscriptionPlan,
} from '../src/lib/micro-subscription-manager.ts';

const provider = '0x1111111111111111111111111111111111111111' as const;
const subscriber = '0x2222222222222222222222222222222222222222' as const;

const plan = (): SubscriptionPlan => ({
  planId: 'plan_types',
  provider,
  cadence: 'custom',
  periodDurationMs: 1000,
  baseCostWei: 10n,
  includedUnits: 0,
  overageUnitPriceWei: 2n,
  maxSpendCapWei: 20n,
  title: 'Plan type validation',
  createdAt: 1000,
});

test('plan validation rejects non-bigint fee fields instead of coercing them', () => {
  const corruptions: Array<[keyof SubscriptionPlan, unknown]> = [
    ['baseCostWei', 10],
    ['baseCostWei', '10'],
    ['overageUnitPriceWei', 2],
    ['overageUnitPriceWei', '2'],
    ['maxSpendCapWei', 20],
    ['maxSpendCapWei', '20'],
    ['planId', 123],
  ];
  for (const [field, value] of corruptions) {
    const bad = { ...plan(), [field]: value } as unknown as SubscriptionPlan;
    assert.throws(
      () => validateSubscriptionPlan(bad),
      /planId|Base plan cost|Overage unit price|Maximum spend cap/,
      `${field} ${String(value)}`,
    );
    assert.throws(
      () => createSubscription(bad, subscriber, { startTimestamp: 1000, verifyInitialPayment: () => true }),
      /planId|Base plan cost|Overage unit price|Maximum spend cap/,
      `${field} ${String(value)}`,
    );
  }
});

test('valid bigint plans still activate and bill overage correctly', () => {
  const valid = plan();
  validateSubscriptionPlan(valid);
  const sub = createSubscription(valid, subscriber, { startTimestamp: 1000, verifyInitialPayment: () => true });
  const usage = recordSubscriptionUsage(sub, valid, 3, 1500);
  assert.equal(usage.approved, true);
  assert.equal(usage.chargeWei, 6n);
  assert.equal(sub.periodSpendWei, 16n);
});
