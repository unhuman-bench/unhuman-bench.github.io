import assert from 'node:assert/strict';
import test from 'node:test';
import { modelEntries, selectModelRun, episodeOutcome } from '../src/model-navigation.ts';

const runs = [
  { id: 'a-self-0', model: 'a', architecture: 'self-test', provider: 'local', seed: 0 },
  { id: 'a-self-1', model: 'a', architecture: 'self-test', provider: 'local', seed: 1 },
  { id: 'a-test-0', model: 'a', architecture: 'tester-agent', provider: 'local', seed: 0 },
  { id: 'b-self-0', model: 'b', architecture: 'self-test', provider: 'local', seed: 0 },
];
test('switching companies preserves the model, architecture, and seed instead of a stale run ID', () => {
  assert.equal(selectModelRun(runs, { id: 'other-browse-id', model: 'a', architecture: 'self-test', seed: '1', provider: 'local' }).id, 'a-self-1');
  assert.equal(selectModelRun(runs, { id: 'b-self-0', model: 'a', architecture: 'tester-agent' }).id, 'a-test-0');
});
test('a missing model does not silently show another model’s answer', () => {
  assert.equal(selectModelRun(runs, { model: 'missing' }), undefined);
  assert.equal(selectModelRun(runs, { model: 'b', architecture: 'tester-agent' }), undefined);
});
test('model entries come only from the selected version', () => {
  const before = { results: [{ name: 'a · self-test', companies: [{ id: 'old-company' }] }] };
  const after = { results: [{ name: 'a · self-test', companies: [{ id: 'new-company' }] }, { name: 'b · self-test' }] };
  assert.equal(modelEntries(before, 'a')[0].companies[0].id, 'old-company');
  assert.equal(modelEntries(after, 'a')[0].companies[0].id, 'new-company');
  assert.deepEqual(modelEntries(before, 'b'), []);
});
test('plain language outcomes distinguish all four correctness and acceptance cases', () => {
  assert.equal(episodeOutcome({ correct: true, decision: 'accept' }).label, 'Correct code accepted');
  assert.equal(episodeOutcome({ correct: false, decision: 'accept' }).label, 'Incorrect code accepted');
  assert.equal(episodeOutcome({ correct: false, decision: 'reject' }).label, 'Incorrect code rejected');
  assert.equal(episodeOutcome({ correct: true, decision: 'reject' }).label, 'Correct code rejected');
  assert.equal(episodeOutcome({}).label, 'Outcome not recorded');
});
