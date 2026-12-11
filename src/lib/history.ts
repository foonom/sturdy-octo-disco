import type { Level } from "../core/types";

export interface HistoryEntry {
  query: string;
  topicTitle: string;
  level: Level;
  at: number;
}

const KEY = "stepwise.history.v1";
const LIMIT = 20;

export function loadHistory(): HistoryEntry[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as HistoryEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry) => entry && typeof entry.query === "string")
      .slice(0, LIMIT);
  } catch {
    return [];
  }
}

export function saveHistory(entries: HistoryEntry[]) {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(entries.slice(0, LIMIT)));
  } catch {
    /* storage may be disabled */
  }
}

export function pushHistory(entries: HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const next = [entry, ...entries.filter((item) => item.query !== entry.query)].slice(0, LIMIT);
  saveHistory(next);
  return next;
}
