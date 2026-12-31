import assert from 'node:assert/strict';
import test from 'node:test';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import type https from 'node:https';
import type {lookup} from 'node:dns/promises';
import {requestPublic} from '../server/outbound.ts';

function mockTransport() {
  const allLookups: unknown[] = [];
  const singleLookups: unknown[] = [];
  const request = ((_url: URL, options: any, callback: (response: any) => void) => {
    options.lookup('ignored', {all: true}, (error: unknown, addresses: unknown) => {
      allLookups.push({error, addresses});
    });
    options.lookup('ignored', {}, (error: unknown, address: string, family: number) => {
      singleLookups.push({error, address, family});
    });
    const req = new EventEmitter() as any;
    req.write = () => {};
    req.destroy = () => {};
    req.end = () => queueMicrotask(() => {
      const response = new PassThrough() as any;
      response.statusCode = 200;
      response.headers = {};
      callback(response);
      response.end('ok');
    });
    return req;
  }) as unknown as typeof https.request;
  return {request, allLookups, singleLookups};
}

test('public IPv6 literal targets are pinned without a DNS lookup', async () => {
  const origin = 'https://[2606:4700:4700::1111]';
  const mock = mockTransport();
  let resolverCalls = 0;
  const resolve = (async () => {
    resolverCalls++;
    return [];
  }) as unknown as typeof lookup;
  const response = await requestPublic(`${origin}/healthz`, {
    allowedOrigins: [origin], resolve, request: mock.request,
  });
  assert.equal(response.status, 200);
  assert.equal(resolverCalls, 0);
  assert.deepEqual(mock.allLookups, [
    {error: null, addresses: [{address: '2606:4700:4700::1111', family: 6}]},
  ]);
  assert.deepEqual(mock.singleLookups, [
    {error: null, address: '2606:4700:4700::1111', family: 6},
  ]);
});

test('non-public IPv6 literal targets are rejected before creating a request', async () => {
  for (const origin of ['https://[::1]', 'https://[::ffff:127.0.0.1]', 'https://[2001:db8::1]']) {
    let requests = 0;
    await assert.rejects(requestPublic(`${origin}/healthz`, {
      allowedOrigins: [new URL(origin).origin],
      request: (() => {
        requests++;
        throw new Error('request must not be created');
      }) as unknown as typeof https.request,
    }), /public addresses/);
    assert.equal(requests, 0, origin);
  }
});
