import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSessionAllowance,
  authorizeSessionSpend,
  type DelegatedAllowanceConfig,
  type SessionSpendRequest,
} from '../src/lib/session-allowance-manager.ts';

const GRANTER = '0x1111111111111111111111111111111111111111' as const;
const DELEGATE = '0x2222222222222222222222222222222222222222' as const;
const MERCHANT = '0x3333333333333333333333333333333333333333' as const;

const grant = (): DelegatedAllowanceConfig =>
  createSessionAllowance('session', GRANTER, DELEGATE, 100n, 100, 200, [MERCHANT]);

const spend = (): SessionSpendRequest => ({
  sessionId: 'session',
  delegateAgent: DELEGATE,
  amountUnits: 10n,
  recipient: MERCHANT,
  timestamp: 150,
});

test('session creation rejects non-bigint allowance budgets', () => {
  for (const totalAllowanceUnits of ['100', 100, null, undefined]) {
    assert.throws(
      () => createSessionAllowance('session', GRANTER, DELEGATE, totalAllowanceUnits as unknown as bigint, 100, 200),
      /strictly positive bigint/i,
    );
  }
});

test('malformed spend amounts are rejected before verification callbacks and cannot corrupt allowance state', () => {
  for (const amountUnits of ['5', 5, null, undefined, true]) {
    const allowance = grant();
    let callbacks = 0;
    let result: ReturnType<typeof authorizeSessionSpend> | undefined;
    assert.doesNotThrow(() => {
      result = authorizeSessionSpend(allowance, { ...spend(), amountUnits: amountUnits as unknown as bigint }, {
        currentTimestamp: 150,
        verifyGrant: () => { callbacks++; return true; },
        verifySpend: () => { callbacks++; return true; },
      });
    });
    assert.equal(result?.isAuthorized, false);
    assert.match(result?.rejectionReason ?? '', /strictly positive bigint/i);
    assert.equal(result?.remainingUnits, 100n);
    assert.equal(callbacks, 0);
    assert.equal(allowance.spentUnits, 0n);
  }
});
