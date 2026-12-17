import type { BenchmarkVersion, Counts, EntryResult, UsageTotals } from "./types";

export type UsageKey = keyof UsageTotals;

export function taskIds(version: BenchmarkVersion): string[] {
  return [...new Set(version.results.flatMap((entry) => entry.tasks?.map((task) => task.id) ?? []))].sort();
}

export function entriesForTask(version: BenchmarkVersion, taskId: string | null): EntryResult[] {
  if (taskId === null) return version.results;
  return version.results.flatMap((entry) => {
    const task = entry.tasks?.find((item) => item.id === taskId);
    return task ? [{ ...entry, intervals: undefined, counts: task.counts, usage: task.usage, taskRuns: task.runs, tasks: [task] }] : [];
  });
}

/** Aggregate recorded counts and usage before computing rates or per-run averages. */
export function entriesForTasks(version: BenchmarkVersion, selected: string[] | null): EntryResult[] {
  if (selected === null) return version.results;
  const ids = new Set(selected);
  return version.results.flatMap((entry) => {
    const tasks = entry.tasks?.filter((task) => ids.has(task.id)) ?? [];
    if (!tasks.length) return [];
    const counts: Counts = { ta: 0, fa: 0, fr: 0, tr: 0 };
    for (const task of tasks) for (const key of ["ta", "fa", "fr", "tr"] as const) counts[key] += task.counts[key];
    // company runs: every other count that all selected companies record adds up
    for (const key of Object.keys(tasks[0].counts)) {
      if (["ta", "fa", "fr", "tr"].includes(key) || !tasks.every((task) => typeof task.counts[key] === "number")) continue;
      counts[key] = tasks.reduce((sum, task) => sum + (task.counts[key] ?? 0), 0);
    }
    const usage: UsageTotals = {};
    for (const key of ["factorySeconds", "totalTokens", "costUsd"] as const) {
      const values = tasks.map((task) => task.usage?.[key]);
      if (values.every((value): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0)) {
        usage[key] = values.reduce((sum, value) => sum + value, 0);
      }
    }
    return [{ ...entry, intervals: undefined, counts, usage, taskRuns: tasks.reduce((sum, task) => sum + task.runs, 0), tasks }];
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
