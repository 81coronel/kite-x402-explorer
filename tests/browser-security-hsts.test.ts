import assert from 'node:assert/strict';
import test from 'node:test';
import type { Request, Response } from 'express';
import { browserSecurityHeaders } from '../server/browser-security.js';

test('browser security headers ask browsers to keep using HTTPS', () => {
  const headers = new Map<string, string>();
  const response = {
    setHeader(name: string, value: string) {
      headers.set(name.toLowerCase(), value);
      return response;
    },
  } as unknown as Response;
  let nextCalled = false;

  browserSecurityHeaders({} as Request, response, () => {
    nextCalled = true;
  });

  assert.equal(nextCalled, true);
  assert.equal(headers.get('strict-transport-security'), 'max-age=31536000');
});
