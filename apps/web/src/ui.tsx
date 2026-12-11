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

export function Section({ title, children, actions }: { title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="dm-section">
      <header className="dm-section__header">
        <h4>{title}</h4>
        {actions}
      </header>
      {children}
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
