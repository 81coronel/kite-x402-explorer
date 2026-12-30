import assert from 'node:assert/strict';
import test from 'node:test';
import ts from 'typescript';
import { buildStreamChannelSnippet } from '../src/lib/stream-channel-snippet.ts';
import type { StreamChannelState } from '../src/lib/stream-channel-router.ts';
import type { ServiceManifest } from '../src/types/service.ts';

const service = (overrides: Partial<ServiceManifest> = {}): ServiceManifest => ({
  name: 'agent-stream', network: 'eip155:2368',
  pay_to: '0x7ec512bAcF9F3a1EC024F9bC5AbFDA3836ADDEa9',
  ...overrides,
} as ServiceManifest);

interface RunnableChannel {
  channel: StreamChannelState;
  updatedChan: StreamChannelState;
}

const routerUrl = new URL('../src/lib/stream-channel-router.ts', import.meta.url).href;

/** Compiles the generated snippet and resolves the router it imports to the Explorer's own module. */
async function runSnippet(code: string): Promise<RunnableChannel> {
  const diagnostics: string[] = [];
  const js = ts.transpileModule(code, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true,
  });
  for (const d of js.diagnostics ?? []) diagnostics.push(ts.flattenDiagnosticMessageText(d.messageText, '\n'));
  assert.deepEqual(diagnostics, [], 'snippet is valid TypeScript');

  const output = js.outputText.replace(
    /from\s+['"]\.\/stream-channel-router['"]/,
    `from ${JSON.stringify(routerUrl)}`,
  );
  assert.match(output, /stream-channel-router\.ts/);
  // ES modules loaded from data: URLs expose no named exports here; return the snippet's own consts.
  const loaded = await import(
    `data:text/javascript;base64,${Buffer.from(output + '\nexport { channel, updatedChan };').toString('base64')}`
  );
  return { channel: loaded.channel, updatedChan: loaded.updatedChan } as RunnableChannel;
}

test('the generated State Channel example runs against the router it imports', async () => {
  const loaded = await runSnippet(buildStreamChannelSnippet(service(), 2368));

  assert.equal(loaded.channel.channelId, 'chan_agent_stream_01');
  assert.equal(loaded.channel.payer, '0x' + '11'.repeat(20));
  assert.equal(loaded.channel.recipient, '0x7ec512bAcF9F3a1EC024F9bC5AbFDA3836ADDEa9');
  assert.equal(loaded.channel.maxChannelCapacityWei, 10n ** 18n);
  assert.equal(loaded.updatedChan.currentNonce, 1);
  assert.equal(loaded.updatedChan.totalCumulativeWei, 10n ** 15n);
});

test('the mainnet example also opens a channel with six-decimal units', async () => {
  const loaded = await runSnippet(buildStreamChannelSnippet(service({ network: 'eip155:2366' }), 2366));
  assert.equal(loaded.channel.maxChannelCapacityWei, 1_000_000n);
  assert.equal(loaded.updatedChan.totalCumulativeWei, 1_000n);
});

test('a manifest name that is not a plain identifier still produces runnable code', async () => {
  const name = 'agent-stream"\nconst x = 1; //';
  const loaded = await runSnippet(buildStreamChannelSnippet(service({ name }), 2368));
  assert.equal(loaded.channel.channelId, `chan_${name.replace(/-/g, '_')}_01`);
});

test('the example no longer contains a placeholder payer', () => {
  const code = buildStreamChannelSnippet(service(), 2368);
  assert.doesNotMatch(code, /YourPayerAddressHere/);
  assert.match(code, /"0x[0-9a-fA-F]{40}", \/\/ example payer address/);
});
