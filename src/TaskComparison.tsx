import type { ReactNode } from "react";
import { ArchitectureIcon } from "./ArchitectureIcon";
import { ComparisonPicker } from "./ComparisonPicker";
import { readComparison } from "./comparison";
import { modelIdentity } from "./model-navigation";
import { derive, formatUsage, MetricScore, ProviderLogo, USAGE_COLUMNS } from "./result-display";
import { entriesForTask, usagePerTask } from "./tasks";
import type { BenchmarkVersion, EntryResult } from "./types";

export function TaskComparison({ version, taskId, query, onChange, taskControl, answerHref, onAnswer }: {
  version: BenchmarkVersion; taskId: string; query: URLSearchParams;
  onChange: (changes: Record<string, string | string[] | null>) => void;
  taskControl: ReactNode; answerHref: (entry: EntryResult) => string; onAnswer: (entry: EntryResult) => void;
}) {
  const entries = entriesForTask(version, taskId);
  const models = [...new Set(version.results.map((entry) => modelIdentity(entry.name).model))];
  const architectures = [...new Set(version.results.map((entry) => modelIdentity(entry.name).architecture))];
  const options = [...version.metrics.map((metric) => ({ id: metric.key, label: metric.label, description: metric.description })),
    ...USAGE_COLUMNS.map((column) => ({ id: column.key, label: column.label, description: column.description }))];
  const selectedModels = readComparison(query, "models", models);
  const selectedMetrics = readComparison(query, "metrics", options.map((option) => option.id));
  const metrics = version.metrics.filter((metric) => selectedMetrics === null || selectedMetrics.includes(metric.key));
  const usage = USAGE_COLUMNS.filter((column) => selectedMetrics === null || selectedMetrics.includes(column.key));
  const architecture = architectures.includes(query.get("compareArchitecture") ?? "") ? query.get("compareArchitecture")! : "";
  const columns = [...metrics.map((metric) => ({ key: metric.key, label: metric.label, description: metric.description, direction: metric.direction })),
    ...usage.map((column) => ({ ...column, direction: "lower" as const }))];
  const sortKey = columns.some((column) => column.key === query.get("compareSort")) ? query.get("compareSort")!
    : columns.find((column) => column.key === version.rankBy)?.key ?? columns[0]?.key;
  const direction = query.get("compareSort") === sortKey && ["asc", "desc"].includes(query.get("compareDirection") ?? "")
    ? query.get("compareDirection") : columns.find((column) => column.key === sortKey)?.direction === "higher" ? "desc" : "asc";
  const valueFor = (entry: EntryResult, key: string | undefined): number | null => {
    const column = USAGE_COLUMNS.find((item) => item.key === key);
    return column ? usagePerTask(entry, column.key) : key ? derive(entry).rates[key as keyof ReturnType<typeof derive>["rates"]] ?? null : null;
  };
  const rows = entries.filter((entry) => {
    const identity = modelIdentity(entry.name);
    return (selectedModels === null || selectedModels.includes(identity.model)) && (!architecture || architecture === identity.architecture);
  }).sort((a, b) => {
    const av = valueFor(a, sortKey), bv = valueFor(b, sortKey);
    if (av === null && bv !== null) return 1;
    if (bv === null && av !== null) return -1;
    return (av !== null && bv !== null ? (av - bv) * (direction === "asc" ? 1 : -1) : 0) || a.name.localeCompare(b.name);
  });
  return <div className="task-comparison">
    <div className="task-toolbar comparison-toolbar">
      {taskControl}
      <label className="task-control">Architecture<select aria-label="Compare architecture" value={architecture}
        onChange={(event) => onChange({ compareArchitecture: event.target.value || null })}>
        <option value="">All architectures</option>{architectures.map((item) => <option key={item} value={item}>{item === "self-test" ? "Self-test" : item === "tester-agent" ? "Tester agent" : item}</option>)}
      </select></label>
      <div className="comparison-controls">
        <ComparisonPicker label="Models" options={models.map((model) => ({ id: model, label: model }))} selected={selectedModels} onChange={(models) => onChange({ models })} />
        <ComparisonPicker label="Metrics" options={options} selected={selectedMetrics} onChange={(metrics) => onChange({ metrics, compareSort: null, compareDirection: null })} />
      </div>
    </div>
    {columns.length === 0 && <p className="task-empty" role="status">Choose a metric above to compare results.</p>}
    <div className="table-wrap"><table className="results-table" aria-label={`Model comparison for ${taskId}`}>
      <thead><tr><th scope="col">Model</th><th scope="col" className="col-architecture">Architecture</th><th scope="col" className="col-provider">Provider</th>
        {columns.map((column) => <th key={column.key} scope="col" className="col-metric" aria-sort={sortKey === column.key ? direction === "asc" ? "ascending" : "descending" : "none"}>
          <button type="button" title={column.description} onClick={() => onChange({ compareSort: column.key, compareDirection: sortKey === column.key ? direction === "asc" ? "desc" : "asc" : column.direction === "higher" ? "desc" : "asc" })}>
            {column.label} <span className="arrow">{sortKey === column.key ? direction === "asc" ? "↑" : "↓" : "↕"}</span>
          </button>
        </th>)}
      </tr></thead>
      <tbody>{rows.map((entry) => { const identity = modelIdentity(entry.name); return <tr key={entry.name}>
        <td><div className="model-cell"><a className="row-name" href={answerHref(entry)} title={`View ${identity.model} answer for ${taskId}`}
          onClick={(event) => { if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); onAnswer(entry); } }}>{identity.model}</a></div></td>
        <td className="col-architecture" title={identity.architecture}><ArchitectureIcon architecture={identity.architecture} /></td>
        <td className="col-provider"><ProviderLogo provider={entry.provider} /></td>
        {metrics.map((metric) => <td key={metric.key} className="col-metric num"><MetricScore metric={metric} value={valueFor(entry, metric.key) ?? undefined} /></td>)}
        {usage.map((column) => <td key={column.key} className="col-usage num" title={valueFor(entry, column.key) === null ? "Not recorded" : column.description}>{formatUsage(valueFor(entry, column.key), column.key)}</td>)}
      </tr>; })}
      {rows.length === 0 && <tr><td colSpan={3 + columns.length} className="task-empty">No results match these selections for this task.</td></tr>}
      </tbody>
    </table></div>
  </div>;
}
