/**
 * File metadata formatting for the explorers — size and modified time.
 *
 * Both surfaces (this Mac's file tree and the remote one) show the same two
 * columns, so the spelling lives here once: a remote row that read
 * "2026-11-07T09:23:11Z" beside a local "2026-11-07 09:23" would be two
 * dialects of one fact.
 *
 * @module utils/fileMeta
 */

/** Placeholder for a value the entry does not carry (a folder's size). */
export const FILE_META_EMPTY = "—";

/**
 * Bytes in a compact, fixed-unit form: `12 B`, `3.4 KB`, `128 KB`, `1.2 GB`.
 * One decimal below 10 units, none above, so the column does not jitter.
 */
export function formatFileSize(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return FILE_META_EMPTY;
  }
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const shown = value < 10 ? value.toFixed(1) : String(Math.round(value));
  return `${shown} ${units[unit]}`;
}

const pad = (value: number): string => String(value).padStart(2, "0");

/**
 * A compact local timestamp: `2026-11-07 09:23`.
 *
 * Deliberately locale-independent: the column is narrow, and a locale's long
 * month names would be truncated to nothing useful. The year is always shown —
 * a file list is read across years, where "11月7日" alone is ambiguous.
 */
export function formatFileModified(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) {
    return FILE_META_EMPTY;
  }
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return FILE_META_EMPTY;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
