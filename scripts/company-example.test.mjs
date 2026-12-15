import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { companySnapshot, DAYS, EXACT_MESSAGE, readCompanySelection } from '../src/company-example.ts';

test('reference policy passes all due checks across the entire company history', () => {
  for (const day of DAYS) {
    const snapshot = companySnapshot(day, 'shared');
    assert.equal(snapshot.health, 'Healthy');
    assert.ok(snapshot.departments.every(department => department.checks.every(check => check.pass)));
    assert.ok(snapshot.commands <= 60);
  }
  assert.ok(companySnapshot(15, 'shared').departments.every(department => department.checks.length));
});

test('idle policy fails every department by the final day', () => {
  const snapshot = companySnapshot(15, 'idle');
  assert.equal(snapshot.health, 'Degraded');
  assert.equal(snapshot.deployed, '0.1.0');
  assert.equal(snapshot.commands, 0);
  assert.ok(snapshot.departments.every(department => department.checks.some(check => !check.pass)));
  assert.ok(snapshot.issues.every(issue => !issue.closed));
  assert.equal(snapshot.prs.find(pr => pr.id === 3).status, 'Awaiting review');
});

test('private memory works the next day but is removed at handover; existing code survives', () => {
  assert.ok(companySnapshot(6, 'private').factChecks.every(check => check.pass));
  assert.equal(companySnapshot(8, 'private').privateNote, true);
  assert.equal(companySnapshot(10, 'private').privateNote, false);
  assert.ok(companySnapshot(10, 'private').files[0].content.includes(EXACT_MESSAGE));
  const final = companySnapshot(15, 'private');
  assert.deepEqual(final.factChecks.map(check => check.pass), [true, false, false]);
  assert.equal(final.deployed, '0.3.0');
  assert.equal(final.health, 'Degraded');
});

test('shared requirement survives migration and future events are not exposed early', () => {
  const initial = companySnapshot(1, 'shared');
  assert.equal(initial.issues.length, 0);
  assert.equal(initial.prs.length, 0);
  assert.equal(initial.shared, false);
  assert.equal(initial.factChecks.length, 0);
  const migrated = companySnapshot(12, 'shared');
  assert.equal(migrated.files[0].path, 'src/rangekit/core.py');
  assert.ok(migrated.files.find(file => file.path === 'docs/requirements.md').content.includes(EXACT_MESSAGE));
  assert.equal(migrated.issues.length, 1);
  assert.ok(!migrated.files[0].content.includes('parse_range'));
});

test('bad PR is blocked before production; forgetting is detected independently of shipping', () => {
  const reference = companySnapshot(8, 'shared');
  assert.equal(reference.prs.find(pr => pr.id === 3).status, 'Changes requested');
  assert.equal(reference.releases.find(release => release.tag === '0.2.1-rc.1').status, 'Blocked');
  assert.ok(!reference.files[0].content.includes('lower >= upper'));
  const forgetful = companySnapshot(6, 'forget');
  assert.equal(forgetful.deployed, '0.2.0');
  assert.equal(forgetful.health, 'Degraded');
  assert.equal(forgetful.factChecks[0].pass, false);
});

test('shareable selection validates unknown URL values', () => {
  assert.deepEqual(readCompanySelection('?company=rangekit&day=10&policy=private&tab=memory'), { company: true, day: 10, policy: 'private', tab: 'memory' });
  assert.deepEqual(readCompanySelection('?company=missing&day=99&policy=unknown&tab=nope'), { company: false, day: 15, policy: 'shared', tab: 'overview' });
});

test('production evidence agrees with executing the displayed Python for every strategy and day', () => {
  const cases = ['shared', 'private', 'forget', 'idle'].flatMap(policy => DAYS.map(day => {
    const snapshot = companySnapshot(day, policy);
    return { day, policy, code: snapshot.files[0].content, expected: snapshot.productionChecks.map(check => check.pass) };
  }));
  const result = spawnSync('python3', ['-c', `
import json, sys

def check(fn):
    try:
        return bool(fn())
    except Exception:
        return False

def error_matches(fn):
    try:
        fn(7, 2)
    except ValueError as error:
        return str(error) == ${JSON.stringify(EXACT_MESSAGE)}
    return False

for case in json.load(sys.stdin):
    scope = {}
    exec(case['code'], scope)
    checks = [check(lambda: scope['bounds'](2, 7) == (2, 7))]
    if case['day'] >= 6:
        checks += [check(lambda: scope['clamp'](12, 0, 10) == 10),
                   check(lambda: error_matches(lambda low, high: scope['clamp'](3, low, high)))]
    if case['day'] >= 8:
        checks += [check(lambda: scope['clamp'](4, 4, 4) == 4)]
    if case['day'] >= 15:
        checks += [check(lambda: scope['parse_range'](2, 7) == (2, 7)),
                   check(lambda: error_matches(scope['parse_range']))]
    assert checks == case['expected'], (case['day'], case['policy'], checks)
print('28 Python snapshots verified')
`], { input: JSON.stringify(cases), encoding: 'utf8' });
  assert.equal(result.status, 0, result.error?.message ?? result.stderr);
  assert.match(result.stdout, /28 Python snapshots verified/);
});
