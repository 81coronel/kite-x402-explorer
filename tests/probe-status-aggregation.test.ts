import assert from 'node:assert/strict';
import test from 'node:test';
import {
  aggregateProbeMetrics,
  type EndpointProbeResult,
} from '../src/lib/multicall-health-aggregator.ts';

function probe(status: EndpointProbeResult['status'], latencyMs = 20): EndpointProbeResult {
  return {
    serviceName: 'local',
    endpointPath: '/v1/task',
    status,
    statusCode: 402,
    latencyMs,
    has402Header: true,
  };
}

test('health aggregation counts every known probe status', () => {
  const summary = aggregateProbeMetrics([
    probe('healthy', 20),
    probe('healthy', 40),
    probe('degraded', 100),
    probe('unreachable', 0),
  ]);
  assert.equal(summary.totalProbed, 4);
  assert.equal(summary.healthyCount, 2);
  assert.equal(summary.degradedCount, 1);
  assert.equal(summary.unreachableCount, 1);
  assert.equal(summary.availabilityRatio, 0.5);
});

test('health aggregation rejects unknown probe statuses instead of corrupting counts', () => {
  for (const status of ['unknown', '', 'healthy ', 'HEALTHY', undefined, null]) {
    assert.throws(
      () => aggregateProbeMetrics([probe('healthy'), probe(status as EndpointProbeResult['status'])]),
      RangeError,
      String(status),
    );
  }
});
