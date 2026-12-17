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

/** Keep shared links to the former company tab working at its new location. */
export function comparisonPageHref(params: URLSearchParams, fallbackCompany?: string | null): string {
  const next = new URLSearchParams(params);
  if (next.get("allCompanies") === "1") next.delete("companies");
  else if (!next.has("companies")) {
    const company = next.get("company") ?? fallbackCompany;
    if (company) next.set("companies", company);
  }
  for (const key of ["tab", "allCompanies", "company", "model", "architecture", "run", "provider", "seed", "episode", "file"]) next.delete(key);
  next.set("view", "compare");
  return `./?${next}`;
}
