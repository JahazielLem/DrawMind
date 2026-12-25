/**
 * Navigation between diagrams: the URL hash is the source of truth
 * (`#/d/<id>`), so the browser's own back/forward work too. This module keeps
 * an in-app trail for the back/forward buttons and a list of recent diagrams.
 */
import { useSyncExternalStore } from "react";

const RECENT_KEY = "dm-recent";
const MAX_RECENT = 8;

type NavState = { trail: string[]; index: number; recent: string[] };

let state: NavState = {
  trail: [],
  index: -1,
  recent: (() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    } catch {
      return [];
    }
  })(),
};
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function routeId(): string | null {
  const m = /#\/d\/([\w-]+)/.exec(location.hash);
  return m ? m[1] : null;
}

export function openDiagram(id: string) {
  if (routeId() === id) return;
  location.hash = `#/d/${id}`;
}

/** Called whenever a diagram is shown, whatever opened it. */
export function visited(id: string) {
  const { trail, index } = state;
  let next: NavState;
  if (trail[index] === id) return;
  if (trail[index - 1] === id) next = { ...state, index: index - 1 };
  else if (trail[index + 1] === id) next = { ...state, index: index + 1 };
  else {
    const t = [...trail.slice(0, index + 1), id];
    next = { ...state, trail: t, index: t.length - 1 };
  }
  const recent = [id, ...state.recent.filter((r) => r !== id)].slice(0, MAX_RECENT);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  state = { ...next, recent };
  emit();
}

/** A deleted diagram leaves the trail and the recent list. */
export function forget(id: string) {
  const trail = state.trail.filter((t) => t !== id);
  const recent = state.recent.filter((r) => r !== id);
  localStorage.setItem(RECENT_KEY, JSON.stringify(recent));
  state = { trail, index: Math.min(state.index, trail.length - 1), recent };
  emit();
}

export const canBack = () => state.index > 0;
export const canForward = () => state.index < state.trail.length - 1;
export const back = () => canBack() && openDiagram(state.trail[state.index - 1]);
export const forward = () => canForward() && openDiagram(state.trail[state.index + 1]);

export function useNav() {
  return useSyncExternalStore(
    (cb) => (subs.add(cb), () => subs.delete(cb)),
    () => state,
  );
}
