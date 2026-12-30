import test from 'node:test';
import assert from 'node:assert/strict';
import { createVaultPool, depositToVault } from '../src/lib/agent-liquidity-vault.js';

const asset = '0x1111111111111111111111111111111111111111' as const;

const params = () => ({
  name: 'verifier-result',
  settlementAsset: asset,
  initialDepositWei: 100n,
  timestamp: 1000,
});

const nonTrueResults: unknown[] = [1, 'true', {}, [], Promise.resolve(true), Symbol('verified')];

test('vault creation requires a literal true from the deposit verifier', () => {
  for (const result of nonTrueResults) {
    assert.throws(
      () => createVaultPool(params(), (() => result) as unknown as () => boolean),
      /Verified initial deposit required/,
      String(result),
    );
  }
});

test('vault deposits require a literal true from the deposit verifier', () => {
  const pool = createVaultPool(params(), () => true);
  for (const result of nonTrueResults) {
    assert.throws(
      () => depositToVault(pool, 10n, (() => result) as unknown as () => boolean),
      /Verified vault deposit required/,
      String(result),
    );
  }
  const updated = depositToVault(pool, 10n, () => true);
  assert.equal(updated.totalDepositedWei, 110n);
});
