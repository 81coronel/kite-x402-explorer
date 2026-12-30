import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAgentBond,
  slashBond,
  MIN_BOND_AMOUNT_WEI,
} from '../src/lib/agent-bonding-escrow.js';

const AGENT = `0x${'12'.repeat(20)}` as `0x${string}`;
const BENEFICIARY = `0x${'ab'.repeat(20)}` as `0x${string}`;
const EVIDENCE = `0x${'cd'.repeat(32)}` as `0x${string}`;
const ZERO_ADDRESS = `0x${'00'.repeat(20)}` as `0x${string}`;
const START = 1_000;

test('createAgentBond rejects the zero agent address', () => {
  assert.throws(
    () => createAgentBond({ agentAddress: ZERO_ADDRESS, depositWei: MIN_BOND_AMOUNT_WEI, timestamp: START }),
    /Invalid agent address/,
  );
});

test('slashBond rejects the zero beneficiary address', () => {
  const bond = createAgentBond({ agentAddress: AGENT, depositWei: MIN_BOND_AMOUNT_WEI * 2n, timestamp: START });
  assert.throws(
    () => slashBond(bond, 1000, ZERO_ADDRESS, 'sla_breach', EVIDENCE, START + 1),
    /Invalid beneficiary address/,
  );
});

test('slashBond still accepts a valid nonzero beneficiary', () => {
  const bond = createAgentBond({ agentAddress: AGENT, depositWei: MIN_BOND_AMOUNT_WEI * 2n, timestamp: START });
  const { updatedBond, slashEvent } = slashBond(bond, 1000, BENEFICIARY, 'sla_breach', EVIDENCE, START + 1);
  assert.equal(slashEvent.beneficiary, BENEFICIARY);
  assert.equal(updatedBond.stakedAmountWei, MIN_BOND_AMOUNT_WEI * 2n - (MIN_BOND_AMOUNT_WEI * 2n) / 10n);
});
