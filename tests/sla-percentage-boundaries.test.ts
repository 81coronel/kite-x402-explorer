import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentSLAOracle } from '../src/lib/agent-sla-oracle.js';

function sample(total: number, failures: number, minUptimePercent: number, maxErrorRatePercent: number) {
  const oracle = new AgentSLAOracle();
  oracle.registerSLASpec({
    serviceId: 'svc', provider: 'provider', minUptimePercent, maxErrorRatePercent,
    maxP95LatencyMs: 100, stakedCollateralKite: 100, penaltyPerBreachKite: 10,
  });
  for (let i = 0; i < total; i++) {
    oracle.recordHeartbeat({
      serviceId: 'svc', agentAddress: 'provider', timestamp: i, blockNumber: i,
      latencyMs: 1, statusCode: i < failures ? 500 : 200, signature: 'local',
    });
  }
  return oracle;
}

test('an error rate exactly at the limit does not trigger a penalty', () => {
  const oracle = sample(100, 7, 93, 7);
  assert.equal(oracle.evaluateSLAMetrics('svc').isCompliant, true);
  assert.equal(oracle.evaluateAndSlash('svc'), null);
  assert.equal(sample(100, 8, 92, 7).evaluateAndSlash('svc')?.violationReason, 'ERROR_RATE_HIGH');
});

test('uptime rounding is for display only, including when selecting the penalty reason', () => {
  const oracle = sample(30, 1, 96.67, 100);
  const metrics = oracle.evaluateSLAMetrics('svc');
  assert.equal(metrics.uptimePercent, 96.67);
  assert.equal(metrics.isCompliant, false);
  assert.equal(oracle.evaluateAndSlash('svc')?.violationReason, 'UPTIME_BREACH');
  assert.equal(sample(30, 1, 96.66, 100).evaluateAndSlash('svc'), null);
});
