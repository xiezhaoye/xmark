/**
 * The remote columns carry the local columns' tools: expand/collapse, the
 * show-all-files switch, new file / new folder, the list/columns toggle and a
 * collapse icon at each column's foot. The rail's tools are its own collapse;
 * the file column's create action goes through the server.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RemoteWindowSurface } from "./RemoteShell";
import { levelKey, useRemoteBrowserStore } from "@/stores/remoteBrowserStore";
import { useRemoteServersStore } from "@/stores/remoteServersStore";
import { useRemoteSessionStore } from "@/stores/remoteSessionStore";
import { useSettingsStore } from "@/stores/settingsStore";
import { useUIStore } from "@/stores/uiStore";

vi.mock("@/services/navigation/settingsWindow", () => ({ openSettingsWindow: () => Promise.resolve() }));

const TOKEN = "a".repeat(64);
const SERVER = { id: "s1", name: "Studio", host: "m4.tailc8e51.ts.net", port: 8740, token: TOKEN };
const GROUPS = [{ id: "g", name: "Work", folders: [{ rootId: "r1", name: "wiki", available: true }] }];

const browse = vi.hoisted(() => ({
  loadGroups: vi.fn(() => Promise.resolve()),
  loadLevel: vi.fn(() => Promise.resolve()),
  createEntry: vi.fn(() => Promise.resolve()),
  failureText: vi.fn(() => "failed"),
}));
vi.mock("@/services/remoteServers/browse", () => browse);

function showServer() {
  useRemoteServersStore.setState({ servers: [SERVER], corrupt: false });
  useRemoteSessionStore.setState({ active: { main: "s1" } });
  useRemoteBrowserStore.setState({
    serverId: "s1",
    connection: { host: SERVER.host, port: SERVER.port, token: TOKEN },
    groups: GROUPS,
    groupsStatus: "ready",
    groupsMessage: null,
    activeRootId: "r1",
    doc: null,
    levels: {
      [levelKey("s1", "r1", "")]: {
        status: "ready",
        entries: [{ name: "note.md", kind: "markdown", relPath: "note.md", size: 3, mtime: 1 }],
      },
    },
    expanded: {},
    showAllFiles: false,
    seq: 0,
  });
  useSettingsStore.setState({
    general: { ...useSettingsStore.getState().general, workspaceRailCollapsed: false },
  });
  useUIStore.setState({ sidebarVisible: true });
}

beforeEach(() => {
  vi.clearAllMocks();
  showServer();
});

describe("Remote column tools", () => {
  it("offers the file column's tree tools and create actions", () => {
    render(<RemoteWindowSurface serverId="s1" column="leading" windowLabel="main" />);
    expect(screen.getByRole("button", { name: "Expand All Folders" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collapse All Folders" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Show All Files" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New File" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New Folder" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close Sidebar" })).toBeInTheDocument();
  });

  it("flips show-all-files and refetches the root", async () => {
    const user = userEvent.setup();
    render(<RemoteWindowSurface serverId="s1" column="leading" windowLabel="main" />);
    await user.click(screen.getByRole("button", { name: "Show All Files" }));
    await waitFor(() => expect(useRemoteBrowserStore.getState().showAllFiles).toBe(true));
    expect(browse.loadLevel).toHaveBeenCalledWith("r1", "", true);
  });

  it("creates a file from the inline field", async () => {
    const user = userEvent.setup();
    render(<RemoteWindowSurface serverId="s1" column="leading" windowLabel="main" />);
    await user.click(screen.getByRole("button", { name: "New File" }));
    const input = screen.getByRole("textbox", { name: "New File" });
    await user.type(input, "fresh.md{Enter}");
    await waitFor(() => expect(browse.createEntry).toHaveBeenCalledWith("r1", "", "fresh.md", "file"));
  });

  it("creates a folder from the inline field", async () => {
    const user = userEvent.setup();
    render(<RemoteWindowSurface serverId="s1" column="leading" windowLabel="main" />);
    await user.click(screen.getByRole("button", { name: "New Folder" }));
    await user.type(screen.getByRole("textbox", { name: "New Folder" }), "notes{Enter}");
    await waitFor(() => expect(browse.createEntry).toHaveBeenCalledWith("r1", "", "notes", "dir"));
  });

  it("collapses each column from its footer", async () => {
    const user = userEvent.setup();
    render(<RemoteWindowSurface serverId="s1" column="leading" windowLabel="main" />);
    await user.click(screen.getByRole("button", { name: "Close Sidebar" }));
    expect(useUIStore.getState().sidebarVisible).toBe(false);
    await user.click(screen.getByRole("button", { name: "Collapse Workspaces" }));
    expect(useSettingsStore.getState().general.workspaceRailCollapsed).toBe(true);
  });
});
