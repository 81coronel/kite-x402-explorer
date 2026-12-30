import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentCapabilityRegistry } from '../src/lib/agent-capability-registry.js';

const provider = `0x${'11'.repeat(20)}` as const;

function registryWithParameters() {
  const registry = new AgentCapabilityRegistry(() => true);
  const capability = registry.registerCapability({
    provider,
    name: 'Tool',
    version: '1.0.0',
    category: 'llm-inference',
    toolSchema: {
      name: 'run',
      description: 'Run the tool',
      parameters: [
        { name: 'payload', type: 'object', description: 'Object argument', required: true },
      ],
    },
    costPerCallUsd: 0.001,
    avgLatencyMs: 100,
    reputationScore: 80,
  });
  return { registry, capability };
}

test('unknown tool arguments are rejected instead of silently ignored', () => {
  const { registry, capability } = registryWithParameters();

  assert.deepEqual(
    registry.validateToolInvocationArgs(capability.capabilityId, { payload: {} }),
    { valid: true, errors: [] },
  );
  assert.deepEqual(
    registry.validateToolInvocationArgs(capability.capabilityId, { payload: {}, extra: 'ignored' }),
    { valid: false, errors: ["Unknown parameter: 'extra'"] },
  );
});
