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
  /** How a non-percent value is shown: "tokens" (compact, e.g. 32.1M) or "rate" (2 decimals). */
  format?: "tokens" | "rate";
  /** Unit appended to a non-percent value, e.g. "/h". */
  unit?: string;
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
  /** Company runs: further counts that add up across companies (everDelivered, undecided, reviewPrs,
   *  deploys, deploysFailed, incidents, restoreDays, healthGainNum, healthGainDen, caiNum, caiDen). */
  [count: string]: number | undefined;
}

/** Totals covering every episode in a row or company; omitted fields were not recorded. */
export interface UsageTotals {
  factorySeconds?: number;
  totalTokens?: number;
  costUsd?: number;
}

export interface CompanyResult {
  /** Scenario identifier from the benchmark runner. */
  id: string;
  /** Number of independent runs (seeds) of this company. */
  runs: number;
  counts: Counts;
  usage?: UsageTotals;
  /** Company runs: the company's GitHub repository (owner/name). */
  repo?: string;
  /** Company runs: other measures of the run (on-time deliveries, health, regressions, ...). */
  details?: Record<string, number | null | undefined>;
  /** Company runs: score of each department, 0-1 (null = not measured for this company). */
  departments?: Record<string, number | null>;
  /** Company runs: each department the quality gate validated, scored against its baselines
   *  ((score − idle) / (perfect − idle), clipped to [−1, 1]); their mean is the company's CAI. */
  autonomy?: Record<string, number>;
  /** Harm charged in departments the gate cannot rank (CAI rule: no damage is free). */
  harm?: Record<string, number>;
  /** company runs: each department measure as [numerator, denominator] (pooled over companies on the site) */
  measures?: Record<string, [number, number]>;
  /** company runs: the real events the company met (colleagues' pull requests, users, advisories, …) */
  events?: Record<string, number>;
}

export interface EntryResult {
  name: string;
  provider: string;
  counts: Counts;
  usage?: UsageTotals;
  companyRuns?: number;
  companies?: CompanyResult[];
  url?: string;
  notes?: string;
  /** Company runs: mean department scores over the companies that measure them. */
  departments?: Record<string, number | null>;
  /** 95% intervals of some metrics, e.g. { uadr: [0.02, 0.11] } (bootstrap over companies). */
  intervals?: Record<string, [number, number]>;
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
