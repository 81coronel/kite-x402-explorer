import test from 'node:test';
import assert from 'node:assert/strict';
import { AgentSLAOracle, type AgentHeartbeat, type SLASpec } from '../src/lib/agent-sla-oracle.js';

function spec(): SLASpec {
  return {
    provider: 'provider',
    serviceId: 'svc',
    minUptimePercent: 99,
    maxP95LatencyMs: 500,
    maxErrorRatePercent: 1,
    stakedCollateralKite: 100,
    penaltyPerBreachKite: 10,
  };
}

function failingHeartbeat(timestamp: number): AgentHeartbeat {
  return {
    agentAddress: '0x1111111111111111111111111111111111111111',
    serviceId: 'svc',
    timestamp,
    blockNumber: timestamp,
    latencyMs: 100,
    statusCode: 500,
    signature: 'local-fixture',
  };
}

test('evaluating the same failing heartbeats twice only slashes once', () => {
  const oracle = new AgentSLAOracle();
  oracle.registerSLASpec(spec());
  for (let i = 0; i < 10; i++) oracle.recordHeartbeat(failingHeartbeat(i));

  const first = oracle.evaluateAndSlash('svc');
  assert.equal(first?.slashedAmountKite, 10);
  assert.equal(first?.remainingCollateralKite, 90);

  assert.equal(oracle.evaluateAndSlash('svc'), null);
  assert.equal(oracle.getPenalties().length, 1);
  assert.equal(oracle.evaluateSLAMetrics('svc').isCompliant, false);
});

test('a new failing heartbeat after a penalty allows the next breach to be slashed', () => {
  const oracle = new AgentSLAOracle();
  oracle.registerSLASpec(spec());
  for (let i = 0; i < 10; i++) oracle.recordHeartbeat(failingHeartbeat(i));

  assert.equal(oracle.evaluateAndSlash('svc')?.slashedAmountKite, 10);
  oracle.recordHeartbeat(failingHeartbeat(10));
  const second = oracle.evaluateAndSlash('svc');
  assert.equal(second?.slashedAmountKite, 10);
  assert.equal(second?.remainingCollateralKite, 80);
  assert.equal(oracle.getPenalties().length, 2);
});
