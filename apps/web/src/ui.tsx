import { useEffect, useState, type ReactNode } from "react";
import { iconUrl } from "./api";

/** Icon rendered from the server icon library as a CSS mask (follows currentColor). */
export function Icon({ name, size = 16, className = "" }: { name: string; size?: number; className?: string }) {
  const url = iconUrl(name, "#000", 24);
  return (
    <span
      className={`dm-icon ${className}`}
      style={{ width: size, height: size, WebkitMaskImage: `url("${url}")`, maskImage: `url("${url}")` }}
      aria-hidden
    />
  );
}

/**
 * A titled block of a panel. `collapsible` sections fold on a click on their
 * title and remember it (per `id`, or per title).
 */
export function Section({
  title,
  children,
  actions,
  collapsible,
  defaultOpen = true,
  id,
}: {
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  id?: string;
}) {
  const key = `dm-section:${id ?? title}`;
  const [open, setOpen] = useState(() => {
    const v = localStorage.getItem(key);
    return v === null ? defaultOpen : v === "1";
  });
  const toggle = () => {
    setOpen(!open);
    localStorage.setItem(key, open ? "0" : "1");
  };
  const shown = !collapsible || open;
  return (
    <section className={`dm-section ${shown ? "" : "is-collapsed"}`}>
      <header className="dm-section__header">
        {collapsible ? (
          <button className="dm-section__toggle" onClick={toggle} aria-expanded={open}>
            <Icon name={open ? "lucide:chevron-down" : "lucide:chevron-right"} size={14} />
            <h4>{title}</h4>
          </button>
        ) : (
          <h4>{title}</h4>
        )}
        {shown && actions}
      </header>
      {shown && children}
    </section>
  );
}

export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("dm-toast", { detail: message }));
}

export function Toasts() {
  const [items, setItems] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    const fn = (e: Event) => {
      const id = Date.now() + Math.random();
      setItems((it) => [...it, { id, text: (e as CustomEvent).detail }]);
      setTimeout(() => setItems((it) => it.filter((x) => x.id !== id)), 3200);
    };
    window.addEventListener("dm-toast", fn);
    return () => window.removeEventListener("dm-toast", fn);
  }, []);
  return (
    <div className="dm-toasts">
      {items.map((i) => (
        <div key={i.id} className="dm-toast">
          {i.text}
        </div>
      ))}
    </div>
  );
}
