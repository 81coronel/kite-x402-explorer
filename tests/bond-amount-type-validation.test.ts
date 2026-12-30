import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAgentBond,
  initiateUnbonding,
  lockTaskCapacity,
  MIN_BOND_AMOUNT_WEI,
} from '../src/lib/agent-bonding-escrow.ts';

const AGENT = `0x${'12'.repeat(20)}` as `0x${string}`;
const START = 1_000;

test('createAgentBond rejects non-bigint deposit amounts', () => {
  for (const depositWei of [50_000_000, '50000000', null, undefined]) {
    assert.throws(
      () => createAgentBond({
        agentAddress: AGENT,
        depositWei: depositWei as unknown as bigint,
        timestamp: START,
      }),
      /Deposit amount must be a bigint/,
    );
  }
});

test('lockTaskCapacity rejects non-bigint requirements without mutating the bond', () => {
  const bond = createAgentBond({
    agentAddress: AGENT,
    depositWei: MIN_BOND_AMOUNT_WEI * 2n,
    timestamp: START,
  });
  for (const requiredWei of [5_000_000, '5000000', null]) {
    assert.throws(
      () => lockTaskCapacity(bond, requiredWei as unknown as bigint, START + 1),
      /strictly positive bigint/,
    );
  }
  assert.equal(bond.activeLockedWei, 0n);
  assert.equal(bond.stakedAmountWei, MIN_BOND_AMOUNT_WEI * 2n);
});

test('initiateUnbonding rejects non-bigint amounts without mutating the bond', () => {
  const bond = createAgentBond({
    agentAddress: AGENT,
    depositWei: MIN_BOND_AMOUNT_WEI * 2n,
    timestamp: START,
  });
  for (const unbondWei of [5_000_000, '5000000', undefined]) {
    assert.throws(
      () => initiateUnbonding(bond, unbondWei as unknown as bigint, 3600, START + 1),
      /strictly positive bigint/,
    );
  }
  assert.equal(bond.unbondingAmountWei, 0n);
  assert.equal(bond.status, 'active');
});
