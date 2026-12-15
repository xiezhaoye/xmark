/**
 * ShareButton — what a share actually hands over.
 *
 * The rule under test is the one that is expensive to get wrong: a CLEAN saved
 * document shares the file (so the recipient gets a real .md/.html), while a
 * DIRTY or untitled buffer shares its text — never the stale file on disk the
 * user is no longer looking at. A refusal from the native side must be visible,
 * not a dead button.
 */
import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTabStore } from "@/stores/tabStore";
import { useDocumentStore } from "@/stores/documentStore";

const W = "main";

const mocks = vi.hoisted(() => ({
  shareDocument: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/contexts/WindowContext", () => ({ useWindowLabel: () => "main" }));
vi.mock("@/services/macos/systemShare", () => ({ shareDocument: mocks.shareDocument }));
vi.mock("sonner", () => ({ toast: { error: mocks.toastError } }));

import { ShareButton } from "./ShareButton";

function openDocument(filePath: string | null, content: string, dirty = false): string {
  const id = useTabStore.getState().createTab(W, filePath);
  useDocumentStore.getState().initDocument(id, content, filePath);
  if (dirty) useDocumentStore.getState().setEditorContent(id, `${content}\nmore`);
  return id;
}

function clickShare() {
  const button = document.querySelector(".editor-toolbar__share") as HTMLButtonElement;
  fireEvent.click(button, { clientX: 12, clientY: 34 });
}

beforeEach(() => {
  mocks.shareDocument.mockReset();
  mocks.shareDocument.mockResolvedValue(undefined);
  mocks.toastError.mockReset();
  useTabStore.setState({ tabs: {}, activeTabId: {}, untitledCounter: 0 });
  useDocumentStore.setState({ documents: {} });
});

afterEach(() => {
  cleanup();
});

describe("ShareButton", () => {
  it("shares the FILE when the document is saved and clean", () => {
    openDocument("/docs/note.md", "# hello");
    render(<ShareButton />);
    clickShare();

    expect(mocks.shareDocument).toHaveBeenCalledWith(
      { path: "/docs/note.md", text: "# hello" },
      { x: 12, y: 34 },
    );
  });

  it("shares the BUFFER when the saved file has unsaved edits", () => {
    openDocument("/docs/note.md", "# hello", true);
    render(<ShareButton />);
    clickShare();

    const [input] = mocks.shareDocument.mock.calls[0];
    expect(input.path).toBeNull();
    expect(input.text).toContain("more");
  });

  it("shares the buffer text when the document was never saved", () => {
    openDocument(null, "# untitled draft");
    render(<ShareButton />);
    clickShare();

    expect(mocks.shareDocument).toHaveBeenCalledWith(
      { path: null, text: "# untitled draft" },
      { x: 12, y: 34 },
    );
  });

  it("surfaces a native refusal instead of failing silently", async () => {
    openDocument("/docs/note.md", "# hello");
    mocks.shareDocument.mockRejectedValue(new Error("unsupported"));
    render(<ShareButton />);
    clickShare();

    await vi.waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("unsupported"));
  });

  it("carries the localized label and an icon-only a11y name is not needed", () => {
    openDocument("/docs/note.md", "x");
    render(<ShareButton />);
    const button = document.querySelector(".editor-toolbar__share") as HTMLButtonElement;
    expect(button.textContent?.trim()).not.toBe("");
    expect(button.querySelector("svg")).not.toBeNull();
  });
});
