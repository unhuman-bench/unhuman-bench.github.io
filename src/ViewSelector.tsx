export type SiteView = "table" | "positioning" | "companies" | "compare";

export const SITE_VIEWS: { id: SiteView; label: string }[] = [
  { id: "table", label: "Table" },
  { id: "positioning", label: "Positioning" },
  { id: "companies", label: "Companies" },
  { id: "compare", label: "Compare models" },
];

export function ViewSelector({ value, onChange, disabledViews = [] }: { value: SiteView; onChange: (view: SiteView) => void; disabledViews?: SiteView[] }) {
  return <div className="benchmark-select site-view-select">
    <select aria-label="Leaderboard view" value={value} onChange={(event) => onChange(event.target.value as SiteView)}>
      {SITE_VIEWS.map((view) => <option key={view.id} value={view.id} disabled={disabledViews.includes(view.id)}>{view.label}</option>)}
    </select>
  </div>;
}
