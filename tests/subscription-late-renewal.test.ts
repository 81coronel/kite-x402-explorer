import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSubscription,
  getSubscriptionSummary,
  processSubscriptionRenewal,
  recordSubscriptionUsage,
  type SubscriptionPlan,
} from '../src/lib/micro-subscription-manager.js';

const provider = '0x1111111111111111111111111111111111111111' as const;
const subscriber = '0x2222222222222222222222222222222222222222' as const;

const plan: SubscriptionPlan = {
  planId: 'late-renewal-plan',
  provider,
  cadence: 'custom',
  periodDurationMs: 1000,
  baseCostWei: 10n,
  includedUnits: 10,
  overageUnitPriceWei: 2n,
  maxSpendCapWei: 20n,
  title: 'Late renewal plan',
  createdAt: 1000,
};

function activeSubscription(startTimestamp = 1000) {
  return createSubscription(plan, subscriber, {
    startTimestamp,
    verifyInitialPayment: () => true,
  });
}

test('a paid renewal that arrives after the period ended starts at the payment time', () => {
  const sub = activeSubscription();
  const latePayment = sub.currentPeriodEnd + 2500;

  const { updatedSubscription, invoice } = processSubscriptionRenewal(sub, plan, {
    paymentSuccess: true,
    currentTimestamp: latePayment,
    verifyPayment: () => true,
  });

  assert.equal(invoice.status, 'paid');
  assert.equal(updatedSubscription.status, 'active');
  assert.equal(updatedSubscription.currentPeriodStart, latePayment);
  assert.equal(updatedSubscription.currentPeriodEnd, latePayment + plan.periodDurationMs);

  // The period the subscriber just paid for must be usable and not already due again.
  const usage = recordSubscriptionUsage(updatedSubscription, plan, 1, latePayment);
  assert.equal(usage.approved, true);
  assert.equal(getSubscriptionSummary(updatedSubscription, plan, latePayment).isRenewalDue, false);
});

test('a paid renewal after failed attempts does not grant an already-expired period', () => {
  const sub = activeSubscription();
  const failed = processSubscriptionRenewal(sub, plan, {
    paymentSuccess: false,
    currentTimestamp: sub.currentPeriodEnd,
  });
  assert.equal(failed.invoice.status, 'failed');

  const latePayment = sub.currentPeriodEnd + 5000;
  const { updatedSubscription, invoice } = processSubscriptionRenewal(failed.updatedSubscription, plan, {
    paymentSuccess: true,
    currentTimestamp: latePayment,
    verifyPayment: () => true,
  });

  assert.equal(invoice.status, 'paid');
  assert.equal(updatedSubscription.consecutiveFailedRenewals, 0);
  assert.equal(updatedSubscription.currentPeriodStart, latePayment);
  assert.equal(updatedSubscription.currentPeriodEnd, latePayment + plan.periodDurationMs);
  assert.equal(recordSubscriptionUsage(updatedSubscription, plan, 1, latePayment).approved, true);
});

test('a renewal paid exactly at period end keeps the contiguous schedule', () => {
  const sub = activeSubscription();
  const { updatedSubscription } = processSubscriptionRenewal(sub, plan, {
    paymentSuccess: true,
    currentTimestamp: sub.currentPeriodEnd,
    verifyPayment: () => true,
  });

  assert.equal(updatedSubscription.currentPeriodStart, sub.currentPeriodEnd);
  assert.equal(updatedSubscription.currentPeriodEnd, sub.currentPeriodEnd + plan.periodDurationMs);
});

test('a failed late renewal leaves the billing period untouched', () => {
  const sub = activeSubscription();
  const { updatedSubscription, invoice } = processSubscriptionRenewal(sub, plan, {
    paymentSuccess: false,
    currentTimestamp: sub.currentPeriodEnd + 2500,
  });

  assert.equal(invoice.status, 'failed');
  assert.equal(updatedSubscription.currentPeriodStart, sub.currentPeriodStart);
  assert.equal(updatedSubscription.currentPeriodEnd, sub.currentPeriodEnd);
});
