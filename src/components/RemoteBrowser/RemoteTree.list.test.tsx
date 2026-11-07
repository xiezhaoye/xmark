/**
 * RemoteTree in list view — the columns, the sort headers and their order.
 *
 * Behaviour under test: the view follows the same persisted preference as the
 * local explorer; a level renders name / modified / size; the header sorts
 * each level with folders kept on top, and clicking the active header flips
 * the direction. Sizes and times come from the level the server already sent,
 * so no extra request is involved.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { levelKey, useRemoteBrowserStore } from "@/stores/remoteBrowserStore";
import { useSettingsStore } from "@/stores/settingsStore";
import type { RemoteTreeEntry } from "@/services/remoteServers/client";
import { RemoteTree } from "./RemoteTree";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
vi.mock("@/services/remoteServers/browse", () => ({
  loadLevel: vi.fn(() => Promise.resolve()),
}));

const SERVER = "s1";
const ROOT = "r1";
const MODIFIED = (day: number) => new Date(2026, 10, day, 9, 0).getTime();

const ENTRIES: RemoteTreeEntry[] = [
  { name: "big.md", kind: "markdown", relPath: "big.md", size: 4096, mtime: MODIFIED(3) },
  { name: "small.md", kind: "markdown", relPath: "small.md", size: 100, mtime: MODIFIED(1) },
  { name: "docs", kind: "dir", relPath: "docs" },
];

function showLevel(entries: RemoteTreeEntry[]) {
  useRemoteBrowserStore.setState({
    serverId: SERVER,
    connection: { host: "h", port: 1, token: "t" },
    levels: { [levelKey(SERVER, ROOT, "")]: { status: "ready", entries } },
    expanded: {},
    doc: null,
  });
}

function rowNames(container: HTMLElement): string[] {
  return [...container.querySelectorAll(".remote-tree__name")].map((el) => el.textContent ?? "");
}

beforeEach(() => {
  useSettingsStore.setState({
    general: { ...useSettingsStore.getState().general, fileExplorerView: "list" },
  });
});

describe("RemoteTree list view", () => {
  it("shows the same three columns as the local list", () => {
    showLevel(ENTRIES);
    const { container } = render(<RemoteTree rootId={ROOT} available />);
    expect(screen.getByRole("columnheader", { name: /explorer.name/ })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /explorer.modified/ })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /explorer.size/ })).toBeInTheDocument();
    expect(screen.getByText("4.0 KB")).toBeInTheDocument();
    expect(screen.getByText("100 B")).toBeInTheDocument();
    expect(screen.getByText("2026-11-03 09:00")).toBeInTheDocument();
    // A folder has no file size.
    expect(container.querySelectorAll(".remote-tree__size")[0].textContent).toBe("—");
  });

  it("sorts by size, folders first, and flips on the second click", async () => {
    const user = userEvent.setup();
    showLevel(ENTRIES);
    const { container } = render(<RemoteTree rootId={ROOT} available />);
    expect(rowNames(container)).toEqual(["docs", "big.md", "small.md"]);

    await user.click(screen.getByRole("button", { name: /explorer.size/ }));
    expect(rowNames(container)).toEqual(["docs", "small.md", "big.md"]);

    await user.click(screen.getByRole("button", { name: /explorer.size/ }));
    expect(rowNames(container)).toEqual(["docs", "big.md", "small.md"]);
  });

  it("sorts by modified date", async () => {
    const user = userEvent.setup();
    showLevel(ENTRIES);
    const { container } = render(<RemoteTree rootId={ROOT} available />);
    await user.click(screen.getByRole("button", { name: /explorer.modified/ }));
    expect(rowNames(container)).toEqual(["docs", "small.md", "big.md"]);
  });

  it("keeps the indented tree when the preference is columns", () => {
    useSettingsStore.setState({
      general: { ...useSettingsStore.getState().general, fileExplorerView: "columns" },
    });
    showLevel(ENTRIES);
    const { container } = render(<RemoteTree rootId={ROOT} available />);
    expect(screen.queryByRole("columnheader")).not.toBeInTheDocument();
    expect(container.querySelector(".remote-tree__row--list")).toBeNull();
  });
});
