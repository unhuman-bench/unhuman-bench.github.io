import { createContext, useEffect, useId, useRef, useState, type ReactNode } from "react";

export const FilterCategoryContext = createContext<{ active: string | null; activate: (label: string) => void }>({ active: null, activate: () => {} });

export function Filters({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  function close() {
    setOpen(false);
    trigger.current?.focus();
  }
  return <div className="filters" ref={container}>
    <button className="filters-trigger" ref={trigger} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(!open)}>
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
        <path d="M3 5h14M3 10h14M3 15h14" /><circle cx="7" cy="5" r="2" /><circle cx="13" cy="10" r="2" /><circle cx="7" cy="15" r="2" />
      </svg>
      Filters
    </button>
    {open && <div id={panelId} className="filters-popover" role="group" aria-label="Filter results">
      <div className="filters-heading"><span>Filters</span><button type="button" onClick={close}>Done</button></div>
      <FilterCategoryContext.Provider value={{ active, activate: setActive }}>
        <div className="filters-groups">{children}</div>
      </FilterCategoryContext.Provider>
    </div>}
  </div>;
}
