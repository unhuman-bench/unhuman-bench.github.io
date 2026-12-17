import { Filters } from "./Filters";
import "./company-explorer.css";
import { ArchitectureIcon } from "./ArchitectureIcon";
import { ComparisonPicker } from "./ComparisonPicker";
import { readComparison } from "./comparison";
import { modelIdentity } from "./model-navigation";
import { derive, formatUsage, MetricScore, ProviderLogo, USAGE_COLUMNS } from "./result-display";
import { entriesForCompanies, companyIds, usagePerCompany } from "./company-selection";
import type { BenchmarkVersion, EntryResult } from "./types";

export function CompanyComparison({ version, companyId, query, onChange, selectedCompanies, answerHref, onAnswer }: {
  version: BenchmarkVersion; companyId: string; query: URLSearchParams;
  onChange: (changes: Record<string, string | string[] | null>) => void;
  selectedCompanies: string[] | null; answerHref: (entry: EntryResult) => string; onAnswer: (entry: EntryResult) => void;
}) {
  const availableCompanies = companyIds(version);
  const entries = entriesForCompanies(version, selectedCompanies);
  const models = [...new Set(version.results.map((entry) => modelIdentity(entry.name).model))];
  const architectures = [...new Set(version.results.map((entry) => modelIdentity(entry.name).architecture))];
  const options = [...version.metrics.map((metric) => ({ id: metric.key, label: metric.label, description: metric.description })),
    ...USAGE_COLUMNS.map((column) => ({ id: column.key, label: column.label, description: column.description }))];
  const selectedModels = readComparison(query, "models", models);
  const selectedMetrics = readComparison(query, "metrics", options.map((option) => option.id));
  const metrics = version.metrics.filter((metric) => selectedMetrics === null || selectedMetrics.includes(metric.key));
  const usage = USAGE_COLUMNS.filter((column) => selectedMetrics === null || selectedMetrics.includes(column.key));
  const selectedArchitectures = query.has("architectures") ? readComparison(query, "architectures", architectures)
    : architectures.includes(query.get("compareArchitecture") ?? "") ? [query.get("compareArchitecture")!] : null;
  const measureRows = [...metrics.map((metric) => ({ key: metric.key, label: metric.label, description: metric.description, direction: metric.direction })),
    ...usage.map((column) => ({ ...column, direction: "lower" as const }))];
  const sortKey = measureRows.some((column) => column.key === query.get("compareSort")) ? query.get("compareSort")!
    : measureRows.find((column) => column.key === version.rankBy)?.key ?? measureRows[0]?.key;
  const direction = query.get("compareSort") === sortKey && ["asc", "desc"].includes(query.get("compareDirection") ?? "")
    ? query.get("compareDirection") : measureRows.find((column) => column.key === sortKey)?.direction === "higher" ? "desc" : "asc";
  const valueFor = (entry: EntryResult, key: string | undefined): number | null => {
    const column = USAGE_COLUMNS.find((item) => item.key === key);
    return column ? usagePerCompany(entry, column.key) : key ? derive(entry).rates[key] ?? null : null;
  };
  const modelColumns = entries.filter((entry) => {
    const identity = modelIdentity(entry.name);
    return (selectedModels === null || selectedModels.includes(identity.model)) && (selectedArchitectures === null || selectedArchitectures.includes(identity.architecture));
  }).sort((a, b) => {
    const av = valueFor(a, sortKey), bv = valueFor(b, sortKey);
    if (av === null && bv !== null) return 1;
    if (bv === null && av !== null) return -1;
    return (av !== null && bv !== null ? (av - bv) * (direction === "asc" ? 1 : -1) : 0) || a.name.localeCompare(b.name);
  });
  return <div className="browse-comparison">
    <div className="browse-toolbar comparison-toolbar">
      <h2>Compare models</h2>
      <Filters>
        <ComparisonPicker label="Companies" options={availableCompanies.map((id) => ({ id, label: id }))} selected={selectedCompanies}
          onChange={(companies) => onChange({ companies })} />
        <ComparisonPicker label="Models" options={models.map((model) => ({ id: model, label: model }))} selected={selectedModels} onChange={(models) => onChange({ models })} />
        <ComparisonPicker label="Metrics" options={options} selected={selectedMetrics} onChange={(metrics) => onChange({ metrics, compareSort: null, compareDirection: null })} />
        <ComparisonPicker label="Architecture" options={architectures.map((id) => ({ id, label: id === "self-test" ? "Self-test" : id === "tester-agent" ? "Tester agent" : id }))}
          selected={selectedArchitectures} onChange={(architectures) => onChange({ architectures, compareArchitecture: null })} />
      </Filters>
    </div>
    {measureRows.length === 0 && <p className="browse-empty" role="status">Choose a metric in Filters to compare results.</p>}
    {modelColumns.length === 0 ? <p className="browse-empty" role="status">No results match these filters. Select companies, models, and architectures in Filters.</p> :
      <div className="table-wrap"><table className="comparison-matrix" aria-label={`Model comparison for ${selectedCompanies === null ? "all companies" : selectedCompanies.length === 1 ? selectedCompanies[0] : `${selectedCompanies.length} companies`}`}>
        <thead><tr><th scope="col" className="comparison-metric-label">Metric</th>
          {modelColumns.map((entry) => {
            const identity = modelIdentity(entry.name);
            return <th key={entry.name} scope="col" className="comparison-model-heading">
              <a className="row-name" href={answerHref(entry)} title={`View ${identity.model} answer for ${entry.companies?.find((company) => company.id === companyId)?.id ?? entry.companies?.[0]?.id ?? companyId}`}
                onClick={(event) => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onAnswer(entry); } }}>{identity.model}</a>
              <div className="comparison-model-meta"><ProviderLogo provider={entry.provider} /><span title={identity.architecture}><ArchitectureIcon architecture={identity.architecture} /></span></div>
            </th>;
          })}
        </tr></thead>
        <tbody>{measureRows.map((measure) => {
          const metric = metrics.find((item) => item.key === measure.key);
          const usageColumn = usage.find((item) => item.key === measure.key);
          return <tr key={measure.key}>
            <th scope="row" className="comparison-metric-label">
              <button type="button" aria-pressed={sortKey === measure.key} title={`Sort models by ${measure.label}. ${measure.description ?? ""}`}
                onClick={() => onChange({ compareSort: measure.key, compareDirection: sortKey === measure.key ? direction === "asc" ? "desc" : "asc" : measure.direction === "higher" ? "desc" : "asc" })}>
                {measure.label}<span aria-hidden="true">{sortKey === measure.key ? direction === "asc" ? "↑" : "↓" : "↕"}</span>
                <span className="visually-hidden">{sortKey === measure.key ? `, sorted ${direction === "asc" ? "ascending" : "descending"}` : ""}</span>
              </button>
            </th>
            {modelColumns.map((entry) => <td key={entry.name} className="num" title={valueFor(entry, measure.key) === null ? "Not recorded" : measure.description}>
              {metric ? <MetricScore metric={metric} value={valueFor(entry, metric.key) ?? undefined} />
                : usageColumn ? formatUsage(valueFor(entry, usageColumn.key), usageColumn.key) : "—"}
            </td>)}
          </tr>;
        })}</tbody>
      </table></div>}
  </div>;
}
