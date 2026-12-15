/**
 * systemShare — the native bridge's wire contract.
 *
 * These pin the exact `invoke` payloads, because the Rust side renames snake_case
 * parameters to camelCase on the wire and a typo there is silent: the sheet
 * simply never opens. Also pinned: the file/text choice (`path` wins, `text`
 * only travels when there is no path), since sharing a stale on-disk copy is
 * exactly the bug the choice exists to prevent.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ invoke: vi.fn() }));

vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));

import {
  copyFilePathToClipboard,
  shareDocument,
  sharePath,
} from "./systemShare";

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.invoke.mockResolvedValue(undefined);
});

describe("shareDocument", () => {
  it("shares the file when a path is given, and never sends the text alongside", async () => {
    await shareDocument({ path: "/docs/note.md", text: "buffer" }, { x: 120, y: 40 });
    expect(mocks.invoke).toHaveBeenCalledWith("share_document", {
      path: "/docs/note.md",
      text: null,
      anchorX: 120,
      anchorY: 40,
    });
  });

  it("shares the text when there is no path (unsaved or dirty buffer)", async () => {
    await shareDocument({ path: null, text: "# draft" });
    expect(mocks.invoke).toHaveBeenCalledWith("share_document", {
      path: null,
      text: "# draft",
      anchorX: null,
      anchorY: null,
    });
  });

  it("propagates a refusal so the caller can toast it", async () => {
    mocks.invoke.mockRejectedValue(new Error("unsupported"));
    await expect(shareDocument({ path: null, text: "x" })).rejects.toThrow("unsupported");
  });
});

describe("sharePath", () => {
  it("is the file-only form of the same command", async () => {
    await sharePath("/docs/a.html", { x: 1, y: 2 });
    expect(mocks.invoke).toHaveBeenCalledWith("share_document", {
      path: "/docs/a.html",
      text: null,
      anchorX: 1,
      anchorY: 2,
    });
  });
});

describe("copyFilePathToClipboard", () => {
  it("asks the native side for a FILE on the pasteboard, not a path string", async () => {
    await copyFilePathToClipboard("/docs/note.md");
    expect(mocks.invoke).toHaveBeenCalledWith("copy_file_to_clipboard", {
      path: "/docs/note.md",
    });
  });

  it("propagates failures", async () => {
    mocks.invoke.mockRejectedValue(new Error("not-found"));
    await expect(copyFilePathToClipboard("/docs/gone.md")).rejects.toThrow("not-found");
  });
});
