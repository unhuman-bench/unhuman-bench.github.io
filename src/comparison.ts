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
