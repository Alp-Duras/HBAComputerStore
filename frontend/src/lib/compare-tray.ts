import { useSyncExternalStore } from 'react';
import { COMPARE_MAX, type CategorySlug } from '@bha/shared';
import { readStorage, removeStorage, writeStorage } from './storage';

/** One part waiting in the compare tray. Display data only; the compare page fetches live data. */
export interface CompareTrayItem {
  id: number;
  displayName: string;
  imageUrl: string | null;
  category: CategorySlug;
}

/** The compare tray (F-12): up to 4 parts of one category, kept in this browser only. */
const KEY = 'bha:compare-tray';
const CHANGE_EVENT = 'bha:compare-tray-change';

function isItem(v: unknown): v is CompareTrayItem {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (
    Number.isInteger(o.id) &&
    typeof o.displayName === 'string' &&
    (o.imageUrl === null || typeof o.imageUrl === 'string') &&
    typeof o.category === 'string'
  );
}

function parse(raw: string | null): CompareTrayItem[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    const items = value.filter(isItem).slice(0, COMPARE_MAX);
    // A tray only ever holds one category; anything else is stale data.
    return items.filter((i) => i.category === items[0]?.category);
  } catch {
    return [];
  }
}

function save(items: CompareTrayItem[]): void {
  if (items.length === 0) removeStorage(KEY);
  else writeStorage(KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function readCompareTray(): CompareTrayItem[] {
  return parse(readStorage(KEY));
}

/** Adds a part. A part of another category replaces the tray; a full tray refuses (false). */
export function addToCompare(item: CompareTrayItem): boolean {
  const items = readCompareTray();
  if (items.some((i) => i.id === item.id)) return true;
  if (items.length > 0 && items[0]!.category !== item.category) {
    save([item]);
    return true;
  }
  if (items.length >= COMPARE_MAX) return false;
  save([...items, item]);
  return true;
}

export function removeFromCompare(id: number): void {
  save(readCompareTray().filter((i) => i.id !== id));
}

export function clearCompare(): void {
  save([]);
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
let lastItems: CompareTrayItem[] = [];
function snapshot(): CompareTrayItem[] {
  const raw = readStorage(KEY);
  if (raw !== lastRaw) {
    lastRaw = raw;
    lastItems = parse(raw);
  }
  return lastItems;
}

/** The tray contents, updated in every tab. */
export function useCompareTray(): CompareTrayItem[] {
  return useSyncExternalStore(subscribe, snapshot, () => lastItems);
}
