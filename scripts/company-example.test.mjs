import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { currentStretch, departmentWork, eventsThroughDay, readCompanySelection } from '../src/company-example.ts';

const company = JSON.parse(readFileSync(new URL('../public/companies/v0.5/mit-lcp__wfdb-python.json', import.meta.url)));

test('real company schedule reconciles with its source metadata', () => {
  assert.equal(company.repo, 'MIT-LCP/wfdb-python');
  assert.equal(company.days, 42);
  assert.deepEqual(departmentWork(company, 42).map(item => item.count), [3, 11, 4, 2, 5, 8, 0]);
  assert.equal(company.events.length, 35);
  assert.deepEqual(company.runs, []);
});

test('period two already has global days; migration occurs on 20 and handover on 22', () => {
  assert.equal(currentStretch(company, 19).stretch, 1);
  assert.equal(currentStretch(company, 20).stretch, 2);
  assert.equal(currentStretch(company, 42).stretch, 2);
  assert.equal(company.events.find(event => event.type === 'migration').day, 20);
  assert.equal(company.events.find(event => event.type === 'handover').day, 22);
  assert.ok(!eventsThroughDay(company, 19).some(event => event.stretch.endsWith('-2')));
  assert.equal(eventsThroughDay(company, 20).filter(event => event.type === 'request').length, 6);
  assert.ok(!eventsThroughDay(company, 21).some(event => event.type === 'handover'));
});

test('repeated ticket numbers remain separate events, even within the same period', () => {
  assert.equal(new Set(company.events.map(event => event.id)).size, company.events.length);
  const repeated = company.events.filter(event => event.ticket === 104 && event.stretch.endsWith('-2'));
  assert.deepEqual(repeated.map(event => event.day), [27, 35]);
  assert.notEqual(repeated[0].id, repeated[1].id);
});

test('no synthetic memory facts, scores, deployments, or hidden answers are published', () => {
  assert.equal(company.facts, 0);
  assert.equal(company.events.filter(event => event.type === 'note').length, 0);
  assert.match(departmentWork(company, 42).find(item => item.name === 'Memory').unit, /not applicable/);
  for (const event of company.events) {
    for (const key of ['correct', 'fault', 'label', 'f2p', 'p2p', 'health', 'score']) assert.ok(!(key in event));
  }
  assert.deepEqual(company.files.map(file => file.path), ['company.json', 'public/HANDBOOK.md']);
  assert.ok(!JSON.stringify(company).includes('FACTORYBENCH-CANARY'));
});

test('URL selection preserves independent events and files and rejects invalid days and tabs', () => {
  const selection = readCompanySelection('?company=mit-lcp__wfdb-python&day=22&tab=memory&event=event-1&file=company.json');
  assert.deepEqual(selection, { company: company.id, day: 22, tab: 'memory', event: 'event-1', file: 'company.json' });
  for (const value of ['-1', 'NaN', 'Infinity', '1.5', '0']) assert.equal(readCompanySelection(`?day=${value}`).day, 42);
  assert.equal(readCompanySelection('?tab=unknown').tab, 'overview');
});
