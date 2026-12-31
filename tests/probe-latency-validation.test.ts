import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateProbeMetrics,
  evaluateEndpointProbe,
  type EndpointProbeResult,
} from '../src/lib/multicall-health-aggregator.js';

const target = { serviceName: 'local', endpointPath: '/v1/task', url: 'https://service.example/v1/task' };

function probe(latencyMs: number): EndpointProbeResult {
  return {
    serviceName: 'local',
    endpointPath: '/v1/task',
    status: 'healthy',
    statusCode: 402,
    latencyMs,
    has402Header: true,
  };
}

test('probe evaluation rejects negative or non-finite latency samples', () => {
  for (const latencyMs of [-1, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.throws(() => evaluateEndpointProbe(target, latencyMs), RangeError);
  }
});

test('metrics aggregation rejects invalid latency instead of reporting a corrupted average', () => {
  for (const latencyMs of [-5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => aggregateProbeMetrics([probe(20), probe(latencyMs)]), RangeError);
  }
  assert.equal(aggregateProbeMetrics([]).averageLatencyMs, 0);
  assert.equal(aggregateProbeMetrics([probe(20), probe(31)]).averageLatencyMs, 25.5);
});

test('batch details stay consistent when callers reuse probe results', () => {
  const input = [probe(20)];
  const summary = aggregateProbeMetrics(input);
  input[0].status = 'degraded';
  input.push(probe(50));
  assert.equal(summary.healthyCount, 1);
  assert.deepEqual(summary.results, [probe(20)]);

  summary.results[0].latencyMs = 99;
  summary.results.pop();
  assert.equal(input[0].latencyMs, 20);
  assert.equal(input.length, 2);

  const empty: EndpointProbeResult[] = [];
  const initial = aggregateProbeMetrics(empty);
  empty.push(probe(10));
  assert.deepEqual(initial.results, []);
});
