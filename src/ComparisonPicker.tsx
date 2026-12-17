import { useContext, useId } from "react";
import { FilterCategoryContext } from "./Filters";

export interface ComparisonOption { id: string; label: string; description?: string; color?: string }

export function ComparisonPicker({ label, options, selected, onChange }: {
  label: string; options: ComparisonOption[]; selected: string[] | null;
  onChange: (next: string[] | null) => void;
}) {
  const { active, activate } = useContext(FilterCategoryContext);
  const open = active === label;
  const optionsId = useId();
  const chosen = selected === null ? options.map((option) => option.id) : selected;
  return <div className="comparison-picker" data-open={open || undefined}>
    <button type="button" className="filter-category" aria-expanded={open} aria-controls={optionsId}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") activate(label); }}
      onFocus={() => activate(label)} onClick={() => activate(label)}>
      {label}<span>{chosen.length === options.length ? "All" : chosen.length}</span>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
    </button>
    {open && <div id={optionsId} className={`comparison-options${options.some((option) => option.color) ? " has-colors" : ""}`} role="group" aria-label={`Choose ${label.toLowerCase()}`}>
      <div className="filter-options-title">{label}</div>
      <div className="comparison-actions"><button type="button" onClick={() => onChange(null)}>Select all</button><button type="button" onClick={() => onChange([])}>Clear</button></div>
      {options.map((option) => {
        const checked = chosen.includes(option.id);
        return <label key={option.id} className={`comparison-option${checked ? " is-selected" : ""}`} title={option.description}>
          <input type="checkbox" checked={checked} onChange={(event) => {
            const next = event.target.checked ? [...chosen, option.id] : chosen.filter((id) => id !== option.id);
            onChange(next.length === options.length ? null : next);
          }} />
          {option.color && <span className="comparison-color" style={{ background: option.color }} aria-hidden="true" />}
          <span className="comparison-option-text">
            <span className="comparison-option-label">{option.label}</span>
            {option.description && <span className="comparison-option-desc">{option.description}</span>}
          </span>
        </label>;
      })}
    </div>}
  </div>;
}
