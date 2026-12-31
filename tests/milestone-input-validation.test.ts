import assert from 'node:assert/strict';
import test from 'node:test';
import { createMilestoneTask } from '../src/lib/task-milestone-escrow.ts';

const CLIENT = '0x1111111111111111111111111111111111111111' as const;
const WORKER = '0x2222222222222222222222222222222222222222' as const;
const validConfig = () => [{ milestoneId: 'one', title: 'One', percentageBps: 10000 }];

test('createMilestoneTask rejects non-bigint deposits without a type error', () => {
  for (const deposit of [100, '100', true, null, undefined, 1.5, Number.NaN]) {
    let error: unknown;
    try {
      createMilestoneTask('task', CLIENT, WORKER, deposit as unknown as bigint, validConfig());
    } catch (caught) {
      error = caught;
    }
    assert.ok(error instanceof Error, String(deposit));
    assert.match(error.message, /deposit must be a bigint/i, String(deposit));
  }
});

test('createMilestoneTask rejects malformed milestone lists and entries without throwing', () => {
  for (const config of [null, undefined, {}, 'one', [null], [undefined], ['one'], [[]]]) {
    let error: unknown;
    try {
      createMilestoneTask('task', CLIENT, WORKER, 100n, config as unknown as ReturnType<typeof validConfig>);
    } catch (caught) {
      error = caught;
    }
    assert.ok(error instanceof Error, JSON.stringify(config));
    assert.match(error.message, /milestones must be an array/i, JSON.stringify(config));
  }
});

test('createMilestoneTask rejects empty milestone IDs and non-string titles', () => {
  for (const milestoneId of ['', '   ', undefined, 42]) {
    assert.throws(
      () => createMilestoneTask('task', CLIENT, WORKER, 100n, [
        { milestoneId: milestoneId as unknown as string, title: 'One', percentageBps: 10000 },
      ]),
      /non-empty string milestoneId/i,
      String(milestoneId),
    );
  }
  for (const title of [undefined, null, 42, {}]) {
    assert.throws(
      () => createMilestoneTask('task', CLIENT, WORKER, 100n, [
        { milestoneId: 'one', title: title as unknown as string, percentageBps: 10000 },
      ]),
      /title must be a string/i,
      String(title),
    );
  }
});

test('existing allocation and duplicate checks still run after input validation', () => {
  assert.throws(
    () => createMilestoneTask('task', CLIENT, WORKER, 100n, [
      { milestoneId: 'one', title: 'One', percentageBps: 20000 },
      { milestoneId: 'two', title: 'Two', percentageBps: -10000 },
    ]),
    /basis points/i,
  );
  assert.throws(
    () => createMilestoneTask('task', CLIENT, WORKER, 100n, [
      { milestoneId: 'one', title: 'One', percentageBps: 5000 },
      { milestoneId: 'one', title: 'Two', percentageBps: 5000 },
    ]),
    /duplicate/i,
  );
});
