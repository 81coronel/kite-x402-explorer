import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import TestRenderer, { act } from 'react-test-renderer';
import { CodeSnippetGenerator } from '../src/components/common/CodeSnippetGenerator.js';
import type { ServiceEndpoint, ServiceManifest } from '../src/types/service.js';

const service: ServiceManifest = {
  schema: 1, name: 'copy-pending-test', display_name: 'Copy pending test', description: 'Fixture',
  maintainer: { github: 'fixture', contact: 'fixture@example.com' },
  status: 'testnet', base_url: 'https://example.com', network: 'eip155:2368',
  pay_to: '0x1111111111111111111111111111111111111111',
  upstream: { name: 'fixture', url: 'https://example.com' }, categories: ['other'],
  endpoints: [],
};
const endpoint: ServiceEndpoint = {
  method: 'GET', path: '/v1/search', summary: 'Fixture', price_usd: '0.001',
};

test('the Copy control is natively disabled while the clipboard write is pending', async () => {
  const originalNavigator = globalThis.navigator;
  const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  let resolveClipboard: ((value: void) => void) | undefined;
  let writes = 0;
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: 'node-test',
      clipboard: {
        writeText: () => {
          writes += 1;
          return new Promise<void>((resolve) => { resolveClipboard = resolve; });
        },
      },
    },
  });

  let renderer: TestRenderer.ReactTestRenderer | undefined;
  try {
    await act(async () => {
      renderer = TestRenderer.create(React.createElement(CodeSnippetGenerator, { service, endpoint }));
    });
    const findCopy = (): TestRenderer.ReactTestInstance =>
      renderer!.root.find((node) => node.type === 'button' && node.props.title === 'Copy snippet');

    assert.equal(findCopy().props.disabled, false);

    let pendingClick: Promise<void> | undefined;
    await act(async () => {
      pendingClick = findCopy().props.onClick() as Promise<void>;
    });
    assert.equal(writes, 1);
    assert.equal(findCopy().props.disabled, true);

    await act(async () => {
      resolveClipboard?.();
      await pendingClick;
    });
    assert.equal(findCopy().props.disabled, false);
    assert.equal(findCopy().props['aria-disabled'], undefined);

    await act(async () => {
      renderer!.unmount();
    });
  } finally {
    if (originalDescriptor) Object.defineProperty(globalThis, 'navigator', originalDescriptor);
    else Object.defineProperty(globalThis, 'navigator', { configurable: true, value: originalNavigator });
  }
});
