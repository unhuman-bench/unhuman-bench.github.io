export type SiteView = "table" | "positioning" | "tasks" | "compare";

export const SITE_VIEWS: { id: SiteView; label: string }[] = [
  { id: "table", label: "Table" },
  { id: "positioning", label: "Positioning" },
  { id: "tasks", label: "Tasks" },
  { id: "compare", label: "Compare models" },
];

export function ViewSelector({ value, onChange }: { value: SiteView; onChange: (view: SiteView) => void }) {
  return <div className="benchmark-select site-view-select">
    <select aria-label="Leaderboard view" value={value} onChange={(event) => onChange(event.target.value as SiteView)}>
      {SITE_VIEWS.map((view) => <option key={view.id} value={view.id}>{view.label}</option>)}
    </select>
  </div>;
}
