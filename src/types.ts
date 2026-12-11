export type Direction = "higher" | "lower";

export interface Metric {
  key: string;
  label: string;
  description?: string;
  /** Whether a higher or lower value is better. */
  direction: Direction;
  /** Display the value as a percentage (ratios in 0-1). */
  percent?: boolean;
  /** Optional formula shown in tooltips. */
  formula?: string;
}

/** Confusion matrix counts for a factory's accept/reject decisions. */
export interface Counts {
  /** True acceptance: correct change accepted. */
  ta: number;
  /** False acceptance: incorrect change accepted. */
  fa: number;
  /** False rejection: correct change rejected. */
  fr: number;
  /** True rejection: incorrect change rejected. */
  tr: number;
}

export interface EntryResult {
  name: string;
  provider: string;
  counts: Counts;
  /** Totals covering every episode in this row; omitted fields were not recorded. */
  usage?: {
    factorySeconds?: number;
    totalTokens?: number;
    costUsd?: number;
  };
  url?: string;
  notes?: string;
}

export interface BenchmarkVersion {
  id: string;
  /** Display label, e.g. "v2.0". */
  label: string;
  updated: string;
  /** Metric key used for the overall rank. Defaults to the first metric. */
  rankBy?: string;
  metrics: Metric[];
  results: EntryResult[];
}

export interface Benchmark {
  id: string;
  name: string;
  /** Ordered newest first; the first version is shown by default. */
  versions: BenchmarkVersion[];
}

export interface LeaderboardData {
  benchmarks: Benchmark[];
}
