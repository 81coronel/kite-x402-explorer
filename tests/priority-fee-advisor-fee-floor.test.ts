import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PriorityFeeAdvisor, observedFeeTiers } from '../src/components/gas/PriorityFeeAdvisor.js';

test('observed fee tiers never round below the base fee', () => {
  const observation = { baseFeeGwei: 0.00001, priorityFeeSamplesGwei: [0, 0, 0] };
  const tiers = observedFeeTiers(observation);

  assert.equal(tiers.length, 3);
  for (const tier of tiers) {
    assert.ok(tier.maxFeePerGasGwei >= observation.baseFeeGwei + tier.maxPriorityFeePerGasGwei);
    assert.ok(tier.maxFeePerGasGwei > 0);
  }
});

test('priority fee advisor renders a positive cap for sub-0.0001 Gwei fee markets', () => {
  const html = renderToStaticMarkup(React.createElement(PriorityFeeAdvisor, {
    observation: { baseFeeGwei: 0.00001, priorityFeeSamplesGwei: [0, 0, 0] },
  }));

  assert.doesNotMatch(html, /Max fee: 0 Gwei/);
  assert.equal((html.match(/Max fee: 0\.00002 Gwei/g) || []).length, 3);
});
