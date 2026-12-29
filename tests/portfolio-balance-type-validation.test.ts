import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AgentPortfolioRebalancer,
  type PortfolioAssetBalance,
  type TokenAllocation,
} from '../src/lib/agent-portfolio-rebalancer.js';

const ADDR_A = `0x${'11'.repeat(20)}` as const;
const ADDR_B = `0x${'22'.repeat(20)}` as const;

const allocation: TokenAllocation = {
  tokenSymbol: 'A',
  tokenAddress: ADDR_A,
  targetWeightBps: 10000,
  minReserveAmount: 0n,
  maxSlippageBps: 100,
};

const validBalance: PortfolioAssetBalance = {
  tokenSymbol: 'A',
  tokenAddress: ADDR_A,
  balance: 100n,
  priceUsdAtomic: 1_000_000n,
  decimals: 6,
};

test('portfolio evaluation rejects non-bigint balance and price values with a validation error', () => {
  const rebalancer = new AgentPortfolioRebalancer([allocation]);
  for (const [field, value] of [
    ['balance', 100],
    ['balance', '100'],
    ['priceUsdAtomic', 1_000_000],
    ['priceUsdAtomic', '1000000'],
  ] as const) {
    assert.throws(
      () => rebalancer.evaluate('0xAgent', [{ ...validBalance, [field]: value } as unknown as PortfolioAssetBalance]),
      { message: /Invalid balance, price, or decimals/ },
      `${field}=${String(value)}`
    );
  }
});

test('portfolio evaluation rejects malformed token addresses before comparing them', () => {
  const rebalancer = new AgentPortfolioRebalancer([allocation]);
  for (const tokenAddress of [undefined, null, 42, '', '   ']) {
    assert.throws(
      () => rebalancer.evaluate('0xAgent', [
        { ...validBalance, tokenAddress } as unknown as PortfolioAssetBalance,
      ]),
      { message: /Balance token address must be a non-empty string/ },
      String(tokenAddress)
    );
  }
});

test('portfolio construction rejects a malformed allocation token address', () => {
  for (const tokenAddress of [undefined, null, 42, '', '   ']) {
    assert.throws(
      () => new AgentPortfolioRebalancer([
        { ...allocation, tokenAddress } as unknown as TokenAllocation,
      ]),
      { message: /Token address must be a non-empty string/ },
      String(tokenAddress)
    );
  }
});

test('valid bigint balances and addresses still evaluate normally', () => {
  const rebalancer = new AgentPortfolioRebalancer([allocation]);
  const result = rebalancer.evaluate('0xAgent', [
    { ...validBalance, tokenAddress: ADDR_B, tokenSymbol: 'UNMANAGED', balance: 0n },
    { ...validBalance },
  ]);
  assert.equal(result.totalPortfolioValueUsd, 100n);
});
