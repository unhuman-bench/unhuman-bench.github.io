import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { entriesForTask, entriesForTasks, taskIds, usagePerTask } from '../src/tasks.ts';

const version = {
  results: [
    {
      name: 'Model A', counts: { ta: 5, fa: 0, fr: 0, tr: 5 }, taskRuns: 2,
      usage: { factorySeconds: 120 },
      tasks: [
        { id: 'task-a', runs: 1, counts: { ta: 1, fa: 0, fr: 0, tr: 4 }, usage: { factorySeconds: 20, costUsd: 0 } },
        { id: 'task-b', runs: 1, counts: { ta: 4, fa: 0, fr: 0, tr: 1 }, usage: { factorySeconds: 100 } },
      ],
    },
    { name: 'Model B', counts: { ta: 3, fa: 1, fr: 1, tr: 0 } },
  ],
};

test('task selection uses task counts and omits models without that task', () => {
  const selected = entriesForTask(version, 'task-a');
  assert.equal(selected.length, 1);
  assert.equal(selected[0].name, 'Model A');
  assert.deepEqual(selected[0].counts, { ta: 1, fa: 0, fr: 0, tr: 4 });
  assert.equal(usagePerTask(selected[0], 'factorySeconds'), 20);
  assert.equal(version.results[0].counts.ta, 5);
  assert.equal(entriesForTask(version, null).length, 2);
  assert.deepEqual(taskIds(version), ['task-a', 'task-b']);
});

test('usage divides by task runs, not episodes, and preserves missing vs zero', () => {
  assert.equal(usagePerTask(version.results[0], 'factorySeconds'), 60);
  assert.equal(usagePerTask(entriesForTask(version, 'task-a')[0], 'costUsd'), 0);
  assert.equal(usagePerTask(entriesForTask(version, 'task-b')[0], 'costUsd'), null);
  assert.equal(usagePerTask({ usage: { costUsd: 5 } }, 'costUsd'), null);
  assert.equal(usagePerTask({ taskRuns: 0, usage: { costUsd: 5 } }, 'costUsd'), null);
});

test('multiple task filters aggregate counts and runs, preserve missing costs, and distinguish clear from all', () => {
  const before = JSON.stringify(version);
  const [entry] = entriesForTasks(version, ['task-a', 'task-b', 'task-a']);
  assert.deepEqual(entry.counts, { ta: 5, fa: 0, fr: 0, tr: 5 });
  assert.equal(entry.taskRuns, 2);
  assert.equal(usagePerTask(entry, 'factorySeconds'), 60);
  assert.equal(usagePerTask(entry, 'costUsd'), null);
  assert.equal(usagePerTask(entriesForTasks(version, ['task-a'])[0], 'costUsd'), 0);
  assert.deepEqual(entriesForTasks(version, []), []);
  assert.deepEqual(entriesForTasks(version, ['missing']), []);
  assert.equal(entriesForTasks(version, null), version.results);
  assert.equal(JSON.stringify(version), before);

  const unequal = { results: [{ ...version.results[0], tasks: [
    { id: 'short', runs: 1, counts: { ta: 1, fa: 0, fr: 0, tr: 0 }, usage: { factorySeconds: 10 } },
    { id: 'long', runs: 3, counts: { ta: 0, fa: 3, fr: 0, tr: 0 }, usage: { factorySeconds: 90 } },
  ] }] };
  const [combined] = entriesForTasks(unequal, ['short', 'long']);
  assert.equal(combined.counts.ta / (combined.counts.ta + combined.counts.fa), 0.25);
  assert.equal(usagePerTask(combined, 'factorySeconds'), 25);
});

test('published task breakdowns reconcile to complete benchmark counts and usage', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/results.json', import.meta.url)));
  for (const benchmark of data.benchmarks) for (const release of benchmark.versions) {
    for (const entry of release.results) {
      if (!entry.tasks) continue;
      assert.equal(new Set(entry.tasks.map(task => task.id)).size, entry.tasks.length);
      assert.equal(entry.tasks.reduce((sum, task) => sum + task.runs, 0), entry.taskRuns);
      for (const key of ['ta', 'fa', 'fr', 'tr']) {
        assert.equal(entry.tasks.reduce((sum, task) => sum + task.counts[key], 0), entry.counts[key]);
      }
      for (const [key, total] of Object.entries(entry.usage ?? {})) {
        const sum = entry.tasks.reduce((sum, task) => sum + task.usage[key], 0);
        assert.ok(Math.abs(sum - total) < 0.001, `${entry.name}: ${key} totals`);
      }
    }
  }
});
