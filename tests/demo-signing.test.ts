import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDemoChallenge } from '../src/lib/demo-challenge.js';
import { bindDemoOffer, checkDemoOffer } from '../src/lib/demo-signing.js';
import { createSignedEIP3009Payload, type BuildEIP3009Params } from '../src/lib/eip3009.js';
import { INITIAL_SERVICES } from '../src/services/sample-services.js';
import { KITE_MAINNET, KITE_TESTNET } from '../src/types/kite.js';

const service = INITIAL_SERVICES[0];
const endpoint = service.endpoints[0];
const [accept] = buildDemoChallenge(service, endpoint).accepts;
const start = 1_800_000_000_000;

test('demo offers bind both Kite price scales exactly, including a one-unit difference', () => {
  for (const chain of [KITE_MAINNET, KITE_TESTNET]) {
    const item = { ...endpoint, price_usd: '0.100001' };
    const target = { ...service, network: chain.network, endpoints: [item] };
    const [terms] = buildDemoChallenge(target, item).accepts;
    for (const delta of [-1n, 0n, 1n]) {
      const amount = (BigInt(terms.amount) + delta).toString();
      const offer = bindDemoOffer({ ...terms, amount }, 'server', target, item, start);
      const checked = checkDemoOffer(offer, target, item, start);
      if (delta === 0n) assert.deepEqual(checked, { validBefore: start / 1000 + 60 });
      else assert.match('error' in checked ? checked.error : '', /price/i);
    }
  }
});

test('matching prices cannot authorize a different service, route, network or recipient', () => {
  const offer = bindDemoOffer(accept, 'server', service, endpoint, start);
  for (const other of [
    { ...service, name: 'another' }, { ...service, base_url: 'https://other.example' },
    { ...service, network: KITE_MAINNET.network },
    { ...service, pay_to: '0x2222222222222222222222222222222222222222' as const },
    { ...service, endpoints: [] },
    { ...service, endpoints: [{ ...endpoint, price_usd: '0.002' }] },
  ]) {
    assert.ok('error' in checkDemoOffer(offer, other, endpoint, start));
  }
  for (const item of [{ ...endpoint, path: '/other' }, { ...endpoint, method: 'DELETE' as const }]) {
    assert.ok('error' in checkDemoOffer(offer, { ...service, endpoints: [item] }, item, start));
  }
  for (const changed of [{ ...accept, asset: KITE_MAINNET.assetAddress }, { ...accept, payTo: KITE_MAINNET.assetAddress }]) {
    assert.ok('error' in checkDemoOffer(bindDemoOffer(changed, 'server', service, endpoint, start), service, endpoint, start));
  }
});

test('offline simulation keeps the original deadline and rejects clock rollback and expiry', () => {
  const offer = bindDemoOffer(accept, 'fallback', service, endpoint, start);
  const deadline = start + accept.maxTimeoutSeconds * 1000;
  assert.deepEqual(checkDemoOffer(offer, service, endpoint, deadline - 1), { validBefore: deadline / 1000 });
  for (const now of [start - 1, deadline, deadline + 1, NaN]) {
    assert.ok('error' in checkDemoOffer(offer, service, endpoint, now));
  }
});

test('expired deadlines cannot reach the signer and live deadlines survive header serialization', async () => {
  const now = Math.floor(Date.now() / 1000);
  const calls: bigint[] = [];
  const params: BuildEIP3009Params = {
    fromAddress: KITE_MAINNET.assetAddress, payToAddress: accept.payTo, amountUnits: accept.amount,
    assetAddress: accept.asset, network: accept.network,
    signTypedDataFn: async ({ message }) => {
      calls.push(message.validBefore);
      return `0x${'11'.repeat(64)}1b`;
    },
  };
  for (const validBefore of [now, now - 1, now + 1.5, Infinity, now + 7200]) {
    await assert.rejects(createSignedEIP3009Payload({ ...params, validBefore }), /deadline/i);
  }
  assert.deepEqual(calls, []);
  const { base64Header } = await createSignedEIP3009Payload({ ...params, validBefore: now + 15 });
  assert.deepEqual(calls, [BigInt(now + 15)]);
  assert.equal(JSON.parse(atob(base64Header)).authorization.validBefore, now + 15);
});

test('a signature returned at the deadline is discarded', async (t) => {
  const now = Math.floor(Date.now() / 1000);
  const validBefore = now + 15;
  await assert.rejects(createSignedEIP3009Payload({
    fromAddress: KITE_MAINNET.assetAddress, payToAddress: accept.payTo, amountUnits: accept.amount,
    assetAddress: accept.asset, network: accept.network, validBefore,
    signTypedDataFn: async () => {
      t.mock.method(Date, 'now', () => validBefore * 1000);
      return `0x${'11'.repeat(64)}1b`;
    },
  }), /deadline passed while signing/i);
});

test('changes to the source offer cannot extend the deadline or change the token domain', () => {
  const terms = { ...accept, extra: { ...accept.extra } };
  const offer = bindDemoOffer(terms, 'server', service, endpoint, start);
  terms.maxTimeoutSeconds += 30;
  terms.extra.name = 'Changed';
  assert.equal(offer.accept.extra?.name, accept.extra?.name);
  assert.ok('error' in checkDemoOffer(offer, service, endpoint, start + accept.maxTimeoutSeconds * 1000));
});
