import assert from 'node:assert/strict';
import test from 'node:test';
import {
  routeComputeRequest,
  type ComputeRoutingRequest,
} from '../src/lib/compute-tier-router.ts';

const PAYER = '0x1234567890123456789012345678901234567890' as const;

function request(overrides: Partial<ComputeRoutingRequest> = {}): ComputeRoutingRequest {
  return {
    requestId: 'req_budget',
    payer: PAYER,
    promptTokens: 100,
    maxCompletionTokens: 10,
    maxBudgetUnits: 1_000_000_000_000_000n,
    ...overrides,
  };
}

test('non-bigint budgets are rejected without throwing', () => {
  let conversions = 0;
  const coercible = {
    valueOf() { conversions++; return 1_000_000_000_000_000; },
    toString() { conversions++; return '1000000000000000'; },
  };
  const invalid = [1000000000000000, '1000000000000000', null, undefined, {}, coercible];
  invalid.forEach((maxBudgetUnits, index) => {
    let decision: ReturnType<typeof routeComputeRequest>;
    assert.doesNotThrow(() => {
      decision = routeComputeRequest(request({
        maxBudgetUnits: maxBudgetUnits as unknown as bigint,
      }));
    });
    const label = `case ${index}`;
    assert.equal(decision!.isRoutable, false, label);
    assert.equal(decision!.selectedTier, undefined, label);
    assert.equal(decision!.estimatedCostUnits, 0n, label);
    assert.equal(decision!.executionTicketHash, undefined, label);
    assert.match(decision!.rejectionReason ?? '', /budget.*bigint/i, label);
  });
  assert.equal(conversions, 0);
});

test('positive bigint budgets still route normally', () => {
  const decision = routeComputeRequest(request());
  assert.equal(decision.isRoutable, true);
  assert.equal(decision.selectedTier, 'balanced');
  assert.ok(decision.estimatedCostUnits <= 1_000_000_000_000_000n);
});
