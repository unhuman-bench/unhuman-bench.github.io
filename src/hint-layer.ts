/** A tooltip for every element with data-hint: one sentence, shown at once on hover or keyboard focus. */
export function installHints(): void {
  if (typeof document === "undefined" || document.getElementById("hint-tip")) return;
  const tip = document.createElement("div");
  tip.id = "hint-tip";
  tip.setAttribute("role", "tooltip");
  document.body.appendChild(tip);
  let current: HTMLElement | null = null;

  const show = (el: HTMLElement) => {
    const text = el.dataset.hint;
    if (!text) return;
    current = el;
    tip.textContent = text;
    tip.classList.add("is-visible");
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 8 + h < window.innerHeight;
    tip.style.left = `${left}px`;
    tip.style.top = `${below ? r.bottom + 8 : r.top - h - 8}px`;
    el.setAttribute("aria-describedby", "hint-tip");
  };
  const hide = () => {
    current?.removeAttribute("aria-describedby");
    current = null;
    tip.classList.remove("is-visible");
  };
  const target = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-hint]") : null);

  document.addEventListener("pointerover", (e) => { const el = target(e); if (el && el !== current) show(el); else if (!el) hide(); });
  document.addEventListener("focusin", (e) => { const el = target(e); if (el) show(el); });
  document.addEventListener("focusout", hide);
  window.addEventListener("scroll", hide, true);
}
