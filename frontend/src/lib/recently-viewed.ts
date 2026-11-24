import { useSyncExternalStore } from 'react';
import { readStorage, removeStorage, writeStorage } from './storage';

/** Device-local list of viewed product ids, newest first (F-15). Never sent to the server. */
const KEY = 'bha:recently-viewed';
export const RECENTLY_VIEWED_MAX = 12;
const CHANGE_EVENT = 'bha:recently-viewed-change';

function parse(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value
      .filter((v): v is number => Number.isInteger(v) && (v as number) > 0)
      .slice(0, RECENTLY_VIEWED_MAX);
  } catch {
    return [];
  }
}

/** The stored ids, newest first. */
export function readRecentlyViewed(): number[] {
  return parse(readStorage(KEY));
}

/** Moves (or adds) a product to the front and keeps the newest 12. */
export function recordRecentlyViewed(productId: number): void {
  const next = [productId, ...readRecentlyViewed().filter((id) => id !== productId)].slice(
    0,
    RECENTLY_VIEWED_MAX,
  );
  writeStorage(KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function clearRecentlyViewed(): void {
  removeStorage(KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) onChange();
  };
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

// useSyncExternalStore needs a stable snapshot, so parse only when the raw string changes.
let lastRaw: string | null = null;
let lastIds: number[] = [];
function snapshot(): number[] {
  const raw = readStorage(KEY);
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastIds = parse(raw);
  }
  return lastIds;
}

/** The recently viewed ids, updated in every tab when the list changes. */
export function useRecentlyViewed(): number[] {
  return useSyncExternalStore(subscribe, snapshot, () => lastIds);
}
