import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AgentCapabilityRegistry,
  type CapabilityRegistrationInput,
} from '../src/lib/agent-capability-registry.js';

const provider = '0x1111111111111111111111111111111111111111';

const input: CapabilityRegistrationInput = {
  provider,
  name: 'Whitespace Tool',
  version: '1.0.0',
  category: 'llm-inference',
  toolSchema: {
    name: 'whitespace_tool',
    description: 'Checks that capability identifiers use the trimmed display name',
    parameters: [],
  },
  costPerCallUsd: 0.001,
  avgLatencyMs: 100,
  reputationScore: 80,
};

test('capability IDs use the trimmed name so whitespace cannot register a duplicate', () => {
  const registry = new AgentCapabilityRegistry(() => true);
  const registered = registry.registerCapability(input);
  assert.equal(registered.name, 'Whitespace Tool');
  assert.equal(
    registered.capabilityId,
    `cap_${provider.slice(2)}_whitespace_tool_1.0.0`
  );

  assert.throws(
    () => registry.registerCapability({ ...input, name: '  Whitespace Tool  ' }),
    /already registered/
  );
  assert.equal(registry.listCapabilities(provider).length, 1);
});
