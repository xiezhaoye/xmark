import { describe, expect, it } from "vitest";
import { FILE_META_EMPTY, formatFileModified, formatFileSize } from "./fileMeta";

describe("formatFileSize", () => {
  it("keeps bytes whole and steps through the units", () => {
    expect(formatFileSize(0)).toBe("0 B");
    expect(formatFileSize(999)).toBe("999 B");
    expect(formatFileSize(1024)).toBe("1.0 KB");
    expect(formatFileSize(1536)).toBe("1.5 KB");
    expect(formatFileSize(128 * 1024)).toBe("128 KB");
    expect(formatFileSize(1.2 * 1024 ** 3)).toBe("1.2 GB");
    expect(formatFileSize(1024 ** 4)).toBe("1.0 TB");
  });

  it("shows the placeholder for values a folder does not carry", () => {
    expect(formatFileSize(undefined)).toBe(FILE_META_EMPTY);
    expect(formatFileSize(null)).toBe(FILE_META_EMPTY);
    expect(formatFileSize(Number.NaN)).toBe(FILE_META_EMPTY);
    expect(formatFileSize(-1)).toBe(FILE_META_EMPTY);
  });
});

describe("formatFileModified", () => {
  it("formats a local timestamp to the minute", () => {
    const stamp = new Date(2026, 10, 7, 9, 23, 45).getTime();
    expect(formatFileModified(stamp)).toBe("2026-11-07 09:23");
  });

  it("pads single-digit parts", () => {
    const stamp = new Date(2026, 0, 2, 3, 4).getTime();
    expect(formatFileModified(stamp)).toBe("2026-01-02 03:04");
  });

  it("shows the placeholder for a missing timestamp", () => {
    expect(formatFileModified(undefined)).toBe(FILE_META_EMPTY);
    expect(formatFileModified(0)).toBe(FILE_META_EMPTY);
    expect(formatFileModified(Number.NaN)).toBe(FILE_META_EMPTY);
  });
});
