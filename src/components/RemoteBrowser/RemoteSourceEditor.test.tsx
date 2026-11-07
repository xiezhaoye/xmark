/**
 * RemoteSourceEditor — the remote write surface.
 *
 * Behaviour under test: the draft starts as the loaded text, editing marks it
 * unsaved, Save posts exactly the draft and reports success, a failure keeps
 * the draft and says so, the ⌘S chord saves, and the menu's Save command is
 * routed here while the editor is mounted (then released on unmount).
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { saveActiveRemoteDocument } from "@/services/remoteServers/activeSave";
import { RemoteSourceEditor } from "./RemoteSourceEditor";

const browse = vi.hoisted(() => ({ saveDocument: vi.fn() }));
vi.mock("@/services/remoteServers/browse", () => browse);

function setup(overrides: Partial<React.ComponentProps<typeof RemoteSourceEditor>> = {}) {
  const onSaved = vi.fn();
  const props = {
    rootId: "r1",
    relPath: "笔记/一条.md",
    text: "old",
    onSaved,
    ...overrides,
  } as React.ComponentProps<typeof RemoteSourceEditor>;
  const view = render(<RemoteSourceEditor {...props} />);
  return { ...view, onSaved, props };
}

beforeEach(() => {
  vi.clearAllMocks();
  browse.saveDocument.mockResolvedValue({ size: 3, mtime: 123 });
});

describe("RemoteSourceEditor", () => {
  it("starts from the loaded text and reports it as saved", () => {
    setup();
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("old");
    expect(screen.getByRole("status")).toHaveTextContent("");
    expect(screen.getByRole("button", { name: /Save/ })).toBeDisabled();
  });

  it("marks an edit unsaved and writes exactly the draft", async () => {
    const user = userEvent.setup();
    const { onSaved } = setup();
    const box = screen.getByRole("textbox");
    await user.clear(box);
    await user.type(box, "new draft");
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved");

    await user.click(screen.getByRole("button", { name: /Save/ }));
    await waitFor(() => expect(browse.saveDocument).toHaveBeenCalledWith("r1", "笔记/一条.md", "new draft"));
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith("new draft", { size: 3, mtime: 123 }));
  });

  it("shows the saved state once the parent's copy catches up", async () => {
    const user = userEvent.setup();
    const { rerender, props } = setup();
    await user.type(screen.getByRole("textbox"), "!");
    await user.click(screen.getByRole("button", { name: /Save/ }));
    await waitFor(() => expect(browse.saveDocument).toHaveBeenCalled());
    rerender(<RemoteSourceEditor {...props} text="old!" />);
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("keeps the draft on failure and says the save failed", async () => {
    browse.saveDocument.mockRejectedValueOnce(new Error("network"));
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByRole("textbox"), "x");
    await user.click(screen.getByRole("button", { name: /Save/ }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Save failed"));
    expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("oldx");
  });

  it("saves on ⌘S from the textarea", async () => {
    const user = userEvent.setup();
    setup();
    await user.type(screen.getByRole("textbox"), "x");
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "s", metaKey: true });
    await waitFor(() => expect(browse.saveDocument).toHaveBeenCalledWith("r1", "笔记/一条.md", "oldx"));
  });

  it("routes the menu's Save command here while mounted and releases it after", async () => {
    const user = userEvent.setup();
    const { unmount } = setup();
    await user.type(screen.getByRole("textbox"), "x");
    expect(saveActiveRemoteDocument()).toBe(true);
    await waitFor(() => expect(browse.saveDocument).toHaveBeenCalled());
    unmount();
    expect(saveActiveRemoteDocument()).toBe(false);
  });
});
