import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DocsView } from '../src/components/docs/DocsView.tsx';
import { KITE_MAINNET, KITE_TESTNET } from '../src/types/kite.ts';

const rpcHost = (rpcUrl: string) => new URL(rpcUrl).host;

test('docs view renders the network reference from the shared chain constants', () => {
  const html = renderToStaticMarkup(React.createElement(DocsView));
  for (const expected of [
    `TESTNET (${KITE_TESTNET.network})`,
    `${KITE_TESTNET.assetSymbol} Token`,
    `${KITE_TESTNET.assetDecimals} decimals, RPC: ${rpcHost(KITE_TESTNET.rpcUrl)}`,
    `MAINNET (${KITE_MAINNET.network})`,
    `${KITE_MAINNET.assetSymbol} Token`,
    `${KITE_MAINNET.assetDecimals} decimals, RPC: ${rpcHost(KITE_MAINNET.rpcUrl)}`,
    KITE_MAINNET.facilitatorUrl,
  ]) {
    assert.ok(html.includes(expected), `expected docs to include "${expected}"`);
  }
});
