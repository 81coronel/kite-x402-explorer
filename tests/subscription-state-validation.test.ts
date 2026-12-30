import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSubscription,
  recordSubscriptionUsage,
  calculateProratedRefund,
  getSubscriptionSummary,
  processSubscriptionRenewal,
  type SubscriptionPlan,
} from '../src/lib/micro-subscription-manager.ts';

const provider = '0x1111111111111111111111111111111111111111' as const;
const subscriber = '0x2222222222222222222222222222222222222222' as const;
const startTime = 1_000_000;

const plan: SubscriptionPlan = {
  planId: 'plan_state',
  provider,
  cadence: 'custom',
  periodDurationMs: 1000,
  baseCostWei: 10n,
  includedUnits: 10,
  overageUnitPriceWei: 2n,
  maxSpendCapWei: 20n,
  title: 'State validation plan',
  createdAt: 1000,
};

function subscription() {
  return createSubscription(plan, subscriber, {
    startTimestamp: startTime,
    verifyInitialPayment: () => true,
  });
}

test('negative period spend cannot bypass the plan spend cap or telemetry', () => {
  const sub = subscription();
  sub.periodSpendWei = -10n;

  assert.throws(() => recordSubscriptionUsage(sub, plan, 5, startTime + 1), /Invalid subscription state/);
  assert.equal(sub.periodUnitsConsumed, 0);
  assert.equal(sub.periodSpendWei, -10n);
  assert.throws(() => getSubscriptionSummary(sub, plan, startTime + 1), /Invalid subscription state/);
  assert.throws(() => calculateProratedRefund(sub, plan, startTime + 1), /Invalid subscription state/);
});

test('negative or unsafe period usage cannot under-bill overage units', () => {
  for (const periodUnitsConsumed of [-1, 1.5, Number.POSITIVE_INFINITY, 2 ** 53]) {
    const sub = subscription();
    sub.periodUnitsConsumed = periodUnitsConsumed;
    assert.throws(
      () => recordSubscriptionUsage(sub, plan, 1, startTime + 1),
      /Invalid subscription state/,
      String(periodUnitsConsumed),
    );
    assert.equal(sub.periodUnitsConsumed, periodUnitsConsumed);
  }
});

test('tampered subscription state is rejected before renewal payment verification', () => {
  const corruptions: Array<(sub: ReturnType<typeof subscription>) => void> = [
    (sub) => { sub.periodSpendWei = 21n; },
    (sub) => { sub.lifetimeSettledWei = -1n; },
    (sub) => { sub.currentPeriodEnd = Number.NaN; },
    (sub) => { sub.currentPeriodEnd = sub.currentPeriodStart - 1; },
    (sub) => { sub.consecutiveFailedRenewals = -1; },
    (sub) => { sub.maxRetryAttempts = 0; },
    (sub) => { sub.autoRenew = 'yes' as unknown as boolean; },
    (sub) => { sub.subscriber = sub.provider; },
  ];

  for (const corrupt of corruptions) {
    const sub = subscription();
    corrupt(sub);
    let verifications = 0;
    assert.throws(
      () => processSubscriptionRenewal(sub, plan, {
        paymentSuccess: true,
        currentTimestamp: startTime + 1000,
        verifyPayment: () => { verifications++; return true; },
      }),
      /Invalid subscription state/,
    );
    assert.equal(verifications, 0);
  }
});

test('valid boundary subscription states remain usable', () => {
  const sub = subscription();
  sub.periodSpendWei = plan.maxSpendCapWei;
  sub.periodUnitsConsumed = Number.MAX_SAFE_INTEGER;
  const summary = getSubscriptionSummary(sub, plan, startTime + 1);
  assert.equal(summary.remainingSpendCapWei, 0n);
  assert.equal(summary.remainingIncludedUnits, 0);
  assert.equal(recordSubscriptionUsage(sub, plan, 1, startTime + 1).approved, false);
});
