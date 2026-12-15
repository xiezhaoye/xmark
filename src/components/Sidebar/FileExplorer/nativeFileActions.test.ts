/**
 * nativeFileActions — Copy (file on the pasteboard) and Share (OS share sheet).
 *
 * What must hold at this layer:
 *   - Copy hands the PATH to the native bridge (the bridge validates it and puts
 *     the file itself on the pasteboard) and names the file in a toast, because
 *     a clipboard change is otherwise invisible;
 *   - a refusal is shown, not swallowed — a silent Copy reads as a broken menu;
 *   - Share opens the sheet and stays quiet on success (the sheet IS the
 *     feedback), but surfaces a failure for the same reason.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  copyFilePathToClipboard: vi.fn(),
  sharePath: vi.fn(),
  showError: vi.fn(),
  success: vi.fn(),
}));

vi.mock("@/services/macos/systemShare", () => ({
  copyFilePathToClipboard: mocks.copyFilePathToClipboard,
  sharePath: mocks.sharePath,
}));

vi.mock("@tauri-apps/api/path", () => ({
  basename: (p: string) => Promise.resolve(p.split("/").pop() ?? ""),
}));

vi.mock("@/services/ime/imeToast", () => ({
  imeToast: { success: mocks.success, error: vi.fn() },
}));

vi.mock("@/services/dialogs/errorDialog", () => ({
  showError: mocks.showError,
  FileErrors: { copyFailed: { kind: "copyFailed" } },
}));

vi.mock("@/i18n", () => ({
  default: { t: (key: string, vars?: { name?: string }) => `${key}:${vars?.name ?? ""}` },
}));

import { copyFileToClipboard, shareFile } from "./nativeFileActions";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.copyFilePathToClipboard.mockResolvedValue(undefined);
  mocks.sharePath.mockResolvedValue(undefined);
});

describe("copyFileToClipboard", () => {
  it("hands the file's path to the native bridge and confirms it to the user", async () => {
    await copyFileToClipboard("/ws/note.md");
    expect(mocks.copyFilePathToClipboard).toHaveBeenCalledWith("/ws/note.md");
    // The confirmation names the file: the toast carries the basename.
    expect(mocks.success).toHaveBeenCalledWith("dialog:toast.fileCopied:note.md");
  });

  it("shows the failure instead of leaving a Copy that did nothing", async () => {
    mocks.copyFilePathToClipboard.mockRejectedValue(new Error("io"));
    await copyFileToClipboard("/ws/note.md");
    expect(mocks.showError).toHaveBeenCalled();
  });
});

describe("shareFile", () => {
  it("opens the native share sheet for the path", async () => {
    await shareFile("/ws/report.html");
    // No anchor when the caller has none: the native side then anchors at the
    // top-right of the window itself.
    expect(mocks.sharePath).toHaveBeenCalledWith("/ws/report.html", undefined);
    // No toast: the share sheet itself is the feedback.
    expect(mocks.success).not.toHaveBeenCalled();
  });

  it("forwards the click point so the sheet opens from the menu item", async () => {
    await shareFile("/ws/report.html", { x: 40, y: 60 });
    expect(mocks.sharePath).toHaveBeenCalledWith("/ws/report.html", { x: 40, y: 60 });
  });

  it("reports a refusal", async () => {
    mocks.sharePath.mockRejectedValue(new Error("unsupported"));
    await shareFile("/ws/report.html");
    expect(mocks.showError).toHaveBeenCalledWith("unsupported");
  });
});
