import test from 'node:test';
import assert from 'node:assert/strict';
import {
  consumeCredit,
  evaluateAgentCreditLine,
  settleCreditDebt,
  type CreditLineProfile,
  type ZKReputationProof,
} from '../src/lib/zk-reputation-credit.js';

const address = '0x1111111111111111111111111111111111111111' as const;

function proof(overrides: Partial<ZKReputationProof> = {}): ZKReputationProof {
  return {
    agentAddress: address,
    reputationScore: 900,
    nullifierHash: '0x01',
    attestationDigest: '0x02',
    issuedAtTimestamp: 10,
    expiresAtTimestamp: 100,
    ...overrides,
  };
}

function profile(): CreditLineProfile {
  return {
    agentAddress: address,
    tier: 'gold',
    maxCreditLimitWei: 100n,
    utilizedCreditWei: 20n,
    availableCreditWei: 80n,
    isEligibleForPostSettlement: true,
    expiresAtTimestamp: 1000,
  };
}

test('invalid or zero proof addresses cannot receive credit or call the verifier', () => {
  let verified = 0;
  const verifyAttestation = () => {
    verified++;
    return true;
  };
  for (const agentAddress of ['', '0x1234', '0x' + '0'.repeat(40), ' ' + address]) {
    const result = evaluateAgentCreditLine(
      proof({ agentAddress: agentAddress as `0x${string}` }),
      { currentTimestamp: 50, verifyAttestation },
    );
    assert.equal(result.tier, 'unverified');
    assert.equal(result.maxCreditLimitWei, 0n);
    assert.equal(result.isEligibleForPostSettlement, false);
  }
  assert.equal(verified, 0);
});

test('profiles with invalid addresses cannot draw or settle credit', () => {
  for (const agentAddress of ['', '0x1234', '0x' + '0'.repeat(40)]) {
    const candidate = { ...profile(), agentAddress: agentAddress as `0x${string}` };
    assert.throws(() => consumeCredit(candidate, 10n), /agent address/i);
    assert.throws(() => settleCreditDebt(candidate, 10n), /agent address/i);
  }
  const now = Math.floor(Date.now() / 1000);
  const valid = evaluateAgentCreditLine(
    proof({ issuedAtTimestamp: now - 1, expiresAtTimestamp: now + 60 }),
    { currentTimestamp: now, verifyAttestation: () => true },
  );
  assert.equal(consumeCredit(valid, 10n).utilizedCreditWei, 10n);
  assert.equal(settleCreditDebt(valid, 10n).utilizedCreditWei, 0n);
});
