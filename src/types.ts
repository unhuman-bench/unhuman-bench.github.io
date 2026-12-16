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
  /** Company runs (v0.5+): requests the company asked for. When set, UADR = delivered / requests
   *  and the confusion-matrix rates (CGR, FAR, FRR) are not measured. */
  requests?: number;
  /** Company runs: requests whose hidden tests pass in production at the end. */
  delivered?: number;
}

/** Totals covering every episode in a row or task; omitted fields were not recorded. */
export interface UsageTotals {
  factorySeconds?: number;
  totalTokens?: number;
  costUsd?: number;
}

export interface TaskResult {
  /** Scenario identifier from the benchmark runner. */
  id: string;
  /** Number of independent runs (seeds) of this task. */
  runs: number;
  counts: Counts;
  usage?: UsageTotals;
  /** Company runs: the company's GitHub repository (owner/name). */
  repo?: string;
  /** Company runs: other measures of the run (on-time deliveries, health, regressions, ...). */
  details?: Record<string, number | null | undefined>;
  /** Company runs: score of each department, 0-1 (null = not measured for this company). */
  departments?: Record<string, number | null>;
}

export interface EntryResult {
  name: string;
  provider: string;
  counts: Counts;
  usage?: UsageTotals;
  taskRuns?: number;
  tasks?: TaskResult[];
  url?: string;
  notes?: string;
  /** Company runs: mean department scores over the companies that measure them. */
  departments?: Record<string, number | null>;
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
