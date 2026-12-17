import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { entriesForCompany, entriesForCompanies, companyIds, usagePerCompany } from '../src/company-selection.ts';

const version = {
  results: [
    {
      name: 'Model A', counts: { ta: 5, fa: 0, fr: 0, tr: 5 }, companyRuns: 2,
      usage: { factorySeconds: 120 },
      companies: [
        { id: 'browse-a', runs: 1, counts: { ta: 1, fa: 0, fr: 0, tr: 4 }, usage: { factorySeconds: 20, costUsd: 0 } },
        { id: 'browse-b', runs: 1, counts: { ta: 4, fa: 0, fr: 0, tr: 1 }, usage: { factorySeconds: 100 } },
      ],
    },
    { name: 'Model B', counts: { ta: 3, fa: 1, fr: 1, tr: 0 } },
  ],
};

test('company selection uses company counts and omits models without that company', () => {
  const selected = entriesForCompany(version, 'browse-a');
  assert.equal(selected.length, 1);
  assert.equal(selected[0].name, 'Model A');
  assert.deepEqual(selected[0].counts, { ta: 1, fa: 0, fr: 0, tr: 4 });
  assert.equal(usagePerCompany(selected[0], 'factorySeconds'), 20);
  assert.equal(version.results[0].counts.ta, 5);
  assert.equal(entriesForCompany(version, null).length, 2);
  assert.deepEqual(companyIds(version), ['browse-a', 'browse-b']);
});

test('usage divides by company runs, not episodes, and preserves missing vs zero', () => {
  assert.equal(usagePerCompany(version.results[0], 'factorySeconds'), 60);
  assert.equal(usagePerCompany(entriesForCompany(version, 'browse-a')[0], 'costUsd'), 0);
  assert.equal(usagePerCompany(entriesForCompany(version, 'browse-b')[0], 'costUsd'), null);
  assert.equal(usagePerCompany({ usage: { costUsd: 5 } }, 'costUsd'), null);
  assert.equal(usagePerCompany({ companyRuns: 0, usage: { costUsd: 5 } }, 'costUsd'), null);
});

test('multiple company filters aggregate counts and runs, preserve missing costs, and distinguish clear from all', () => {
  const before = JSON.stringify(version);
  const [entry] = entriesForCompanies(version, ['browse-a', 'browse-b', 'browse-a']);
  assert.deepEqual(entry.counts, { ta: 5, fa: 0, fr: 0, tr: 5 });
  assert.equal(entry.companyRuns, 2);
  assert.equal(usagePerCompany(entry, 'factorySeconds'), 60);
  assert.equal(usagePerCompany(entry, 'costUsd'), null);
  assert.equal(usagePerCompany(entriesForCompanies(version, ['browse-a'])[0], 'costUsd'), 0);
  assert.deepEqual(entriesForCompanies(version, []), []);
  assert.deepEqual(entriesForCompanies(version, ['missing']), []);
  assert.equal(entriesForCompanies(version, null), version.results);
  assert.equal(JSON.stringify(version), before);

  const unequal = { results: [{ ...version.results[0], companies: [
    { id: 'short', runs: 1, counts: { ta: 1, fa: 0, fr: 0, tr: 0 }, usage: { factorySeconds: 10 } },
    { id: 'long', runs: 3, counts: { ta: 0, fa: 3, fr: 0, tr: 0 }, usage: { factorySeconds: 90 } },
  ] }] };
  const [combined] = entriesForCompanies(unequal, ['short', 'long']);
  assert.equal(combined.counts.ta / (combined.counts.ta + combined.counts.fa), 0.25);
  assert.equal(usagePerCompany(combined, 'factorySeconds'), 25);
});

test('published company breakdowns reconcile to complete benchmark counts and usage', () => {
  const data = JSON.parse(readFileSync(new URL('../src/data/results.json', import.meta.url)));
  for (const benchmark of data.benchmarks) for (const release of benchmark.versions) {
    for (const entry of release.results) {
      if (!entry.companies) continue;
      assert.equal(new Set(entry.companies.map(company => company.id)).size, entry.companies.length);
      assert.equal(entry.companies.reduce((sum, company) => sum + company.runs, 0), entry.companyRuns);
      for (const key of ['ta', 'fa', 'fr', 'tr']) {
        assert.equal(entry.companies.reduce((sum, company) => sum + company.counts[key], 0), entry.counts[key]);
      }
      for (const [key, total] of Object.entries(entry.usage ?? {})) {
        const sum = entry.companies.reduce((sum, company) => sum + company.usage[key], 0);
        assert.ok(Math.abs(sum - total) < 0.001, `${entry.name}: ${key} totals`);
      }
    }
  }
});
