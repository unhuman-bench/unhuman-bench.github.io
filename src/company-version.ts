import type { BenchmarkVersion } from "./types";

/** A version whose rows count requests and deliveries (company runs, v0.5+) instead of accept/reject decisions. */
export function isCompanyVersion(version: BenchmarkVersion | undefined): boolean {
  return !!version && version.results.length > 0 && version.results.every((entry) => entry.counts.requests !== undefined);
}
