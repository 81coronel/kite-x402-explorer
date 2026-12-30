import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSubscription,
  processSubscriptionRenewal,
  type SubscriptionPlan,
} from '../src/lib/micro-subscription-manager.ts';

const provider = '0x1111111111111111111111111111111111111111' as const;
const subscriber = '0x2222222222222222222222222222222222222222' as const;

const plan: SubscriptionPlan = {
  planId: 'plan_boolean_flags',
  provider,
  cadence: 'daily',
  periodDurationMs: 86_400_000,
  baseCostWei: 10n,
  includedUnits: 10,
  overageUnitPriceWei: 1n,
  maxSpendCapWei: 100n,
  title: 'Boolean flag plan',
  createdAt: 1_700_000_000_000,
};

function subscription(autoRenew: boolean = true) {
  return createSubscription(plan, subscriber, {
    startTimestamp: 1_700_000_000_000,
    autoRenew,
    verifyInitialPayment: () => true,
  });
}

test('subscriptions reject non-boolean autoRenew flags before activation', () => {
  for (const autoRenew of ['false', 'true', 0, 1, null]) {
    assert.throws(
      () => createSubscription(plan, subscriber, {
        autoRenew: autoRenew as unknown as boolean,
        verifyInitialPayment: () => true,
      }),
      /autoRenew must be a boolean/i,
      String(autoRenew),
    );
  }
  assert.equal(subscription(false).autoRenew, false);
  assert.equal(subscription(true).autoRenew, true);
});

test('renewal requires a literal boolean payment result before charging or marking paid', () => {
  const sub = subscription();
  let verifications = 0;
  for (const paymentSuccess of ['false', 'true', 0, 1, null, undefined]) {
    assert.throws(
      () => processSubscriptionRenewal(sub, plan, {
        paymentSuccess: paymentSuccess as unknown as boolean,
        currentTimestamp: sub.currentPeriodEnd,
        verifyPayment: () => {
          verifications++;
          return true;
        },
      }),
      /paymentSuccess must be a boolean/i,
      String(paymentSuccess),
    );
  }
  assert.equal(verifications, 0);
  assert.equal(sub.currentPeriodStart, 1_700_000_000_000);
  assert.equal(sub.currentPeriodEnd, 1_700_086_400_000);

  const failed = processSubscriptionRenewal(sub, plan, {
    paymentSuccess: false,
    currentTimestamp: sub.currentPeriodEnd,
  });
  assert.equal(failed.invoice.status, 'failed');
  assert.equal(failed.updatedSubscription.consecutiveFailedRenewals, 1);
});
