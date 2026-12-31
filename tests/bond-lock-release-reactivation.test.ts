import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateBondTier,
  createAgentBond,
  initiateUnbonding,
  lockTaskCapacity,
  releaseTaskCapacity,
  slashBond,
  MIN_BOND_AMOUNT_WEI,
} from '../src/lib/agent-bonding-escrow.js';

const AGENT = `0x${'12'.repeat(20)}` as `0x${string}`;
const BENEFICIARY = `0x${'ab'.repeat(20)}` as `0x${string}`;
const EVIDENCE = `0x${'cd'.repeat(32)}` as `0x${string}`;
const START = 1_000;

test('releaseTaskCapacity reactivates an undercollateralized bond once released locks restore coverage', () => {
  const bond = createAgentBond({ agentAddress: AGENT, depositWei: 100_000_000n, timestamp: START });
  const locked = lockTaskCapacity(bond, 90_000_000n, START + 1);
  const { updatedBond: slashed } = slashBond(locked, 5000, BENEFICIARY, 'sla_breach', EVIDENCE, START + 2);

  assert.equal(slashed.status, 'slashed');
  assert.equal(slashed.stakedAmountWei, 50_000_000n);
  assert.equal(slashed.activeLockedWei, 90_000_000n);

  // Releasing 30M still leaves 60M locked against 50M staked.
  const stillUndercollateralized = releaseTaskCapacity(slashed, 30_000_000n, true, START + 3);
  assert.equal(stillUndercollateralized.activeLockedWei, 60_000_000n);
  assert.equal(stillUndercollateralized.status, 'slashed');
  assert.equal(calculateBondTier(stillUndercollateralized).maxConcurrentTasks, 0);

  // Releasing another 20M drops locked balance to 40M <= 50M staked while meeting MIN_BOND_AMOUNT_WEI.
  const restored = releaseTaskCapacity(stillUndercollateralized, 20_000_000n, true, START + 4);
  assert.equal(restored.activeLockedWei, 40_000_000n);
  assert.equal(restored.status, 'active');
  assert.ok(calculateBondTier(restored).maxConcurrentTasks > 0);

  const relocked = lockTaskCapacity(restored, 10_000_000n, START + 5);
  assert.equal(relocked.activeLockedWei, 50_000_000n);
});

test('releaseTaskCapacity keeps a bond slashed when remaining stake is below minimum', () => {
  const bond = createAgentBond({ agentAddress: AGENT, depositWei: 15_000_000n, timestamp: START });
  const locked = lockTaskCapacity(bond, 10_000_000n, START + 1);
  const { updatedBond: slashed } = slashBond(locked, 5000, BENEFICIARY, 'sla_breach', EVIDENCE, START + 2);

  assert.equal(slashed.stakedAmountWei, 7_500_000n);
  assert.ok(slashed.stakedAmountWei < MIN_BOND_AMOUNT_WEI);
  assert.equal(slashed.status, 'slashed');

  const cleared = releaseTaskCapacity(slashed, 10_000_000n, false, START + 3);
  assert.equal(cleared.activeLockedWei, 0n);
  assert.equal(cleared.status, 'slashed');

  const unbonding = initiateUnbonding(cleared, 7_500_000n, 3600, START + 4);
  assert.equal(unbonding.status, 'unbonding');
  assert.equal(unbonding.unbondingAmountWei, 7_500_000n);
});

test('releaseTaskCapacity rejects terminal withdrawn bonds and non-bigint release amounts', () => {
  const bond = createAgentBond({ agentAddress: AGENT, depositWei: 20_000_000n, timestamp: START });
  const locked = lockTaskCapacity(bond, 10_000_000n, START + 1);

  assert.throws(
    () => releaseTaskCapacity({ ...locked, status: 'withdrawn' }, 5_000_000n, true, START + 2),
    /withdrawn/i
  );
  assert.throws(
    () => releaseTaskCapacity(locked, 5_000_000 as unknown as bigint, true, START + 2),
    /strictly positive/i
  );
});
