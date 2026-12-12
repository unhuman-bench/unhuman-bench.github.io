import { useEffect, useRef } from "react";

export interface ComparisonOption { id: string; label: string; description?: string }

export function ComparisonPicker({ label, options, selected, onChange }: {
  label: string; options: ComparisonOption[]; selected: string[] | null;
  onChange: (next: string[] | null) => void;
}) {
  const container = useRef<HTMLDetailsElement>(null);
  const chosen = selected === null ? options.map((option) => option.id) : selected;
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node) && container.current) container.current.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && container.current?.open) {
        container.current.open = false;
        container.current.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", escape); };
  }, []);
  return <details ref={container} className="comparison-picker">
    <summary>{label}<span>{chosen.length === options.length ? "All" : chosen.length}</span>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>
    </summary>
    <div className="comparison-options" role="group" aria-label={`Choose ${label.toLowerCase()}`}>
      <div className="comparison-actions"><button type="button" onClick={() => onChange(null)}>Select all</button><button type="button" onClick={() => onChange([])}>Clear</button></div>
      {options.map((option) => <label key={option.id} title={option.description}>
        <input type="checkbox" checked={chosen.includes(option.id)} onChange={(event) => {
          const next = event.target.checked ? [...chosen, option.id] : chosen.filter((id) => id !== option.id);
          onChange(next.length === options.length ? null : next);
        }} />
        <span>{option.label}</span>
      </label>)}
    </div>
  </details>;
}
