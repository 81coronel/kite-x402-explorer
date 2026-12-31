import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createConsensusProposal,
  submitAgentCommitment,
  type AgentCommitment,
} from '../src/lib/multi-agent-consensus-engine.ts';

const client = ('0x' + '1'.repeat(40)) as `0x${string}`;
const agent = ('0x' + 'a'.repeat(40)) as `0x${string}`;
const hash = ('0x' + 'ab'.repeat(32)) as `0x${string}`;

const base = {
  proposalId: 'prop-bigint-validation',
  clientAddress: client,
  rewardPoolWei: 1000n,
  quorumThreshold: 1,
  minNodes: 1,
  maxNodes: 2,
  durationSeconds: 300,
  currentTimestamp: 1000,
};

const commitment = (overrides: Partial<AgentCommitment> = {}): AgentCommitment => ({
  agentAddress: agent,
  resultHash: hash,
  signature: '0xsig',
  computeUnits: 10n,
  submittedAt: 1010,
  ...overrides,
});

test('createConsensusProposal rejects non-bigint reward pools', () => {
  for (const rewardPoolWei of [1000, '1000', null, undefined, {}] as unknown[]) {
    assert.throws(
      () => createConsensusProposal({ ...base, rewardPoolWei: rewardPoolWei as bigint }),
      /Reward pool must be strictly positive/
    );
  }
  assert.equal(createConsensusProposal(base).rewardPoolWei, 1000n);
});

test('submitAgentCommitment rejects non-bigint compute units without recording the commitment', () => {
  const proposal = createConsensusProposal(base);
  for (const computeUnits of [10, '10', null, undefined, 10.5] as unknown[]) {
    assert.throws(
      () => submitAgentCommitment(proposal, commitment({ computeUnits: computeUnits as bigint }), 1010),
      /Compute units must be positive/
    );
  }
  assert.equal(proposal.commitments.length, 0);
  assert.equal(submitAgentCommitment(proposal, commitment(), 1010).commitments.length, 1);
});
