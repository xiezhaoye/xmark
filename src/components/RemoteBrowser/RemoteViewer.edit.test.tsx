/**
 * The remote draft survives a mode switch.
 *
 * Behaviour under test: edit → preview → edit keeps what was typed. The draft
 * lives in the loader, not in the editor, precisely so a glance at the rendered
 * page (or the source) does not silently discard it.
 *
 * @vitest-environment jsdom
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RemoteViewer } from "./RemoteViewer";

const browse = vi.hoisted(() => ({
  loadDocument: vi.fn(),
  loadImage: vi.fn(),
  failureText: vi.fn(() => "failed"),
}));
vi.mock("@/services/remoteServers/browse", () => browse);
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/components/RemoteBrowser/RemoteMarkdown", () => ({
  RemoteMarkdown: ({ text }: { text: string }) => <div data-testid="rendered">{text}</div>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  browse.loadDocument.mockResolvedValue({ text: "old", kind: "markdown", size: 3, mtime: 1 });
});

describe("RemoteViewer edit mode", () => {
  it("keeps the draft across edit → preview → edit", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<RemoteViewer rootId="r1" relPath="a.md" mode="edit" />);
    const box = await screen.findByRole("textbox");
    expect((box as HTMLTextAreaElement).value).toBe("old");
    await user.clear(box);
    await user.type(box, "new");

    rerender(<RemoteViewer rootId="r1" relPath="a.md" mode="preview" />);
    expect(screen.getByTestId("rendered")).toHaveTextContent("old");

    rerender(<RemoteViewer rootId="r1" relPath="a.md" mode="edit" />);
    await waitFor(() =>
      expect((screen.getByRole("textbox") as HTMLTextAreaElement).value).toBe("new"),
    );
  });
});
