import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createVaultPool,
  depositToVault,
  authorizeAgentCreditLine,
  drawLiquidityForPayment,
  repayLiquidity,
} from '../src/lib/agent-liquidity-vault.js';

const asset = '0x1111111111111111111111111111111111111111' as const;
const agent = '0x2222222222222222222222222222222222222222' as const;
const invalidAmounts: unknown[] = [100, '100', null, undefined, 100.5, Number.NaN];

function setup() {
  const pool = createVaultPool({
    name: 'amount-types',
    settlementAsset: asset,
    initialDepositWei: 1000n,
    reserveRatioBps: 1000,
  }, () => true);
  const creditLine = authorizeAgentCreditLine({
    pool,
    agentAddress: agent,
    creditLimitWei: 500n,
    velocityLimitWei: 100n,
    velocityWindowSeconds: 3600,
  });
  return { pool, creditLine };
}

test('vault creation rejects non-bigint initial deposits before verifying them', () => {
  for (const initialDepositWei of invalidAmounts) {
    let verifications = 0;
    assert.throws(
      () => createVaultPool({
        name: 'invalid-deposit',
        settlementAsset: asset,
        initialDepositWei: initialDepositWei as bigint,
      }, () => {
        verifications++;
        return true;
      }),
      /bigint/i,
      String(initialDepositWei),
    );
    assert.equal(verifications, 0, String(initialDepositWei));
  }
});

test('vault deposits reject non-bigint amounts without calling the verifier', () => {
  const { pool } = setup();
  for (const amountWei of invalidAmounts) {
    let verifications = 0;
    assert.throws(
      () => depositToVault(pool, amountWei as bigint, () => {
        verifications++;
        return true;
      }),
      /bigint/i,
      String(amountWei),
    );
    assert.equal(verifications, 0, String(amountWei));
  }
});

test('credit lines reject non-bigint limits and velocity caps', () => {
  const { pool } = setup();
  for (const value of invalidAmounts) {
    assert.throws(
      () => authorizeAgentCreditLine({
        pool,
        agentAddress: agent,
        creditLimitWei: value as bigint,
        velocityLimitWei: 100n,
      }),
      /bigint/i,
      'credit limit ' + String(value),
    );
    assert.throws(
      () => authorizeAgentCreditLine({
        pool,
        agentAddress: agent,
        creditLimitWei: 500n,
        velocityLimitWei: value as bigint,
      }),
      /bigint/i,
      'velocity limit ' + String(value),
    );
  }
});

test('draws and repayments reject non-bigint amounts without changing state', () => {
  const { pool, creditLine } = setup();
  const drawn = drawLiquidityForPayment(pool, creditLine, 20n, 1000);
  for (const value of invalidAmounts) {
    assert.throws(
      () => drawLiquidityForPayment(drawn.pool, drawn.creditLine, value as bigint, 1000),
      /bigint/i,
      'draw ' + String(value),
    );
    assert.throws(
      () => repayLiquidity(drawn.pool, drawn.creditLine, value as bigint),
      /bigint/i,
      'repay ' + String(value),
    );
  }
  assert.equal(drawn.pool.availableLiquidityWei, 980n);
  assert.equal(drawn.pool.allocatedLiquidityWei, 20n);
  assert.equal(drawn.creditLine.currentDrawnWei, 20n);
});
