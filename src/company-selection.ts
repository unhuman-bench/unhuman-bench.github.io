import type { BenchmarkVersion, Counts, EntryResult, UsageTotals } from "./types";

export type UsageKey = keyof UsageTotals;

export function companyIds(version: BenchmarkVersion): string[] {
  return [...new Set(version.results.flatMap((entry) => entry.companies?.map((company) => company.id) ?? []))].sort();
}

export function entriesForCompany(version: BenchmarkVersion, companyId: string | null): EntryResult[] {
  if (companyId === null) return version.results;
  return version.results.flatMap((entry) => {
    const company = entry.companies?.find((item) => item.id === companyId);
    return company ? [{ ...entry, intervals: undefined, counts: company.counts, usage: company.usage, companyRuns: company.runs, companies: [company] }] : [];
  });
}

/** Aggregate recorded counts and usage before computing rates or per-run averages. */
export function entriesForCompanies(version: BenchmarkVersion, selected: string[] | null): EntryResult[] {
  if (selected === null) return version.results;
  const ids = new Set(selected);
  return version.results.flatMap((entry) => {
    const companies = entry.companies?.filter((company) => ids.has(company.id)) ?? [];
    if (!companies.length) return [];
    const counts: Counts = { ta: 0, fa: 0, fr: 0, tr: 0 };
    for (const company of companies) for (const key of ["ta", "fa", "fr", "tr"] as const) counts[key] += company.counts[key];
    // company runs: every other count that all selected companies record adds up
    for (const key of Object.keys(companies[0].counts)) {
      if (["ta", "fa", "fr", "tr"].includes(key) || !companies.every((company) => typeof company.counts[key] === "number")) continue;
      counts[key] = companies.reduce((sum, company) => sum + (company.counts[key] ?? 0), 0);
    }
    // CAI counts every selected company: one the model did not finish counts 0 (nobody at work)
    if (typeof counts.caiDen === "number") counts.caiDen = ids.size;
    const usage: UsageTotals = {};
    for (const key of ["factorySeconds", "totalTokens", "costUsd"] as const) {
      const values = companies.map((company) => company.usage?.[key]);
      if (values.every((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0)) {
        usage[key] = values.reduce((sum, value) => sum + value, 0);
      }
    }
    return [{ ...entry, intervals: undefined, counts, usage, companyRuns: companies.reduce((sum, company) => sum + company.runs, 0), companies }];
  });
}

export function usagePerCompany(entry: EntryResult, key: UsageKey): number | null {
  const total = entry.usage?.[key];
  const runs = entry.companyRuns;
  return typeof total === "number" && Number.isFinite(total) && total >= 0
    && typeof runs === "number" && Number.isFinite(runs) && runs > 0
    ? total / runs
    : null;
}
