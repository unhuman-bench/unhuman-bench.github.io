/** Missing parameters mean all options; an empty parameter is an explicit empty selection. */
export function readComparison(params: URLSearchParams, key: string, allowed: string[]): string[] | null {
  if (!params.has(key)) return null;
  return [...new Set(params.getAll(key))].filter((value) => allowed.includes(value));
}
export function writeComparison(params: URLSearchParams, key: string, values: string[] | null) {
  params.delete(key);
  if (values === null) return;
  for (const value of values.length ? values : [""]) params.append(key, value);
}

/** Keep shared links to the former task tab working at its new location. */
export function comparisonPageHref(params: URLSearchParams, fallbackTask?: string | null): string {
  const next = new URLSearchParams(params);
  if (next.get("allTasks") === "1") next.delete("tasks");
  else if (!next.has("tasks")) {
    const task = next.get("task") ?? fallbackTask;
    if (task) next.set("tasks", task);
  }
  for (const key of ["tab", "allTasks", "task", "model", "architecture", "run", "provider", "seed", "episode", "file"]) next.delete(key);
  next.set("view", "compare");
  return `./?${next}`;
}
