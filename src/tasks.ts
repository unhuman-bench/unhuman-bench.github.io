import type { BenchmarkVersion, EntryResult, UsageTotals } from "./types";

export type UsageKey = keyof UsageTotals;

export function taskIds(version: BenchmarkVersion): string[] {
  return [...new Set(version.results.flatMap((entry) => entry.tasks?.map((task) => task.id) ?? []))].sort();
}

export function entriesForTask(version: BenchmarkVersion, taskId: string | null): EntryResult[] {
  if (taskId === null) return version.results;
  return version.results.flatMap((entry) => {
    const task = entry.tasks?.find((item) => item.id === taskId);
    return task ? [{ ...entry, counts: task.counts, usage: task.usage, taskRuns: task.runs, tasks: [task] }] : [];
  });
}

export function usagePerTask(entry: EntryResult, key: UsageKey): number | null {
  const total = entry.usage?.[key];
  const runs = entry.taskRuns;
  return typeof total === "number" && Number.isFinite(total) && total >= 0
    && typeof runs === "number" && Number.isFinite(runs) && runs > 0
    ? total / runs
    : null;
}
