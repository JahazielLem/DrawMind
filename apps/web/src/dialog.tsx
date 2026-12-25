/**
 * In-app dialogs that replace the browser's prompt() and confirm(), so every
 * question looks like the rest of DrawMind and follows the theme.
 *
 *   const v = await askText({ title: "New diagram", fields: [{ name: "name", label: "Name" }] });
 *   if (await askConfirm({ title: "Delete?", danger: true })) …
 */
import { useEffect, useRef, useState, type FormEvent } from "react";

export type Field = { name: string; label: string; value?: string; placeholder?: string; hint?: string; type?: "text" | "password"; options?: string[] };
type TextRequest = { kind: "text"; title: string; message?: string; fields: Field[]; ok?: string; resolve: (v: Record<string, string> | null) => void };
type ConfirmRequest = { kind: "confirm"; title: string; message?: string; ok?: string; danger?: boolean; resolve: (v: boolean) => void };
type Request = TextRequest | ConfirmRequest;

let push: ((r: Request) => void) | null = null;
export const hasDialogHost = () => !!push;

export function askText(opts: Omit<TextRequest, "kind" | "resolve">): Promise<Record<string, string> | null> {
  return new Promise((resolve) => (push ? push({ kind: "text", ...opts, resolve }) : resolve(null)));
}

export function askConfirm(opts: Omit<ConfirmRequest, "kind" | "resolve">): Promise<boolean> {
  return new Promise((resolve) => (push ? push({ kind: "confirm", ...opts, resolve }) : resolve(false)));
}

/** Mount once near the root. */
export function DialogHost() {
  const [queue, setQueue] = useState<Request[]>([]);
  useEffect(() => {
    push = (r) => setQueue((q) => [...q, r]);
    return () => {
      push = null;
    };
  }, []);
  const current = queue[0];
  if (!current) return null;
  const done = () => setQueue((q) => q.slice(1));
  return current.kind === "text" ? <TextDialog key={queue.length} req={current} done={done} /> : <ConfirmDialog key={queue.length} req={current} done={done} />;
}

function Shell({ title, message, children, onCancel }: { title: string; message?: string; children: React.ReactNode; onCancel: () => void }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener("keydown", fn, true);
    return () => window.removeEventListener("keydown", fn, true);
  }, [onCancel]);
  return (
    <div className="dm-dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCancel()}>
      <div className="dm-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {message && <p className="dm-dialog__message">{message}</p>}
        {children}
      </div>
    </div>
  );
}

function TextDialog({ req, done }: { req: TextRequest; done: () => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(req.fields.map((f) => [f.name, f.value ?? ""])));
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => {
    first.current?.focus();
    first.current?.select();
  }, []);
  const cancel = () => {
    req.resolve(null);
    done();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!values[req.fields[0].name]?.trim()) return first.current?.focus();
    req.resolve(values);
    done();
  };
  return (
    <Shell title={req.title} message={req.message} onCancel={cancel}>
      <form onSubmit={submit} className="dm-dialog__form">
        {req.fields.map((f, i) => (
          <label key={f.name} className="dm-dialog__field">
            <span>{f.label}</span>
            <input
              ref={i === 0 ? first : undefined}
              type={f.type ?? "text"}
              value={values[f.name]}
              placeholder={f.placeholder}
              list={f.options ? `dm-dl-${f.name}` : undefined}
              onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
            />
            {f.options && (
              <datalist id={`dm-dl-${f.name}`}>
                {f.options.map((o) => (
                  <option key={o} value={o} />
                ))}
              </datalist>
            )}
            {f.hint && <small>{f.hint}</small>}
          </label>
        ))}
        <div className="dm-dialog__actions">
          <button type="button" className="dm-btn" onClick={cancel}>
            Cancel
          </button>
          <button type="submit" className="dm-btn dm-btn--primary">
            {req.ok ?? "OK"}
          </button>
        </div>
      </form>
    </Shell>
  );
}

function ConfirmDialog({ req, done }: { req: ConfirmRequest; done: () => void }) {
  const ok = useRef<HTMLButtonElement>(null);
  useEffect(() => ok.current?.focus(), []);
  const answer = (v: boolean) => {
    req.resolve(v);
    done();
  };
  return (
    <Shell title={req.title} message={req.message} onCancel={() => answer(false)}>
      <div className="dm-dialog__actions">
        <button className="dm-btn" onClick={() => answer(false)}>
          Cancel
        </button>
        <button ref={ok} className={`dm-btn ${req.danger ? "dm-btn--danger-solid" : "dm-btn--primary"}`} onClick={() => answer(true)}>
          {req.ok ?? "OK"}
        </button>
      </div>
    </Shell>
  );
}
