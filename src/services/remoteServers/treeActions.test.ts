/**
 * Bulk tree actions: a bounded expand-all, an instant collapse-all, and the
 * list/show-all toggle that must refetch rather than filter.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { levelKey, useRemoteBrowserStore } from "@/stores/remoteBrowserStore";
import type { RemoteTreeEntry } from "./client";
import { MAX_EXPAND_DIRS, collapseAllRemote, expandAllRemote, toggleShowAllRemote } from "./treeActions";

const browse = vi.hoisted(() => ({ loadLevel: vi.fn() }));
vi.mock("./browse", () => browse);

const SERVER = "s1";
const ROOT = "r1";

function dir(name: string, relPath: string): RemoteTreeEntry {
  return { name, kind: "dir", relPath };
}

function seed(levels: Record<string, RemoteTreeEntry[]>) {
  browse.loadLevel.mockImplementation(async (_rootId: string, path: string) => {
    useRemoteBrowserStore
      .getState()
      .setLevel(levelKey(SERVER, ROOT, path), { status: "ready", entries: levels[path] ?? [] });
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  useRemoteBrowserStore.setState({
    serverId: SERVER,
    connection: { host: "h", port: 1, token: "t" },
    activeRootId: ROOT,
    levels: {},
    expanded: {},
    showAllFiles: false,
    doc: null,
  });
});

describe("expandAllRemote", () => {
  it("loads each folder level once and expands every folder", async () => {
    seed({
      "": [dir("a", "a"), dir("docs", "docs")],
      a: [dir("c", "a/c")],
      "a/c": [],
      docs: [],
    });
    await expandAllRemote(ROOT);
    expect(browse.loadLevel.mock.calls.map((call) => call[1]).sort()).toEqual(["", "a", "a/c", "docs"]);
    const expanded = useRemoteBrowserStore.getState().expanded;
    expect(expanded[levelKey(SERVER, ROOT, "a")]).toBe(true);
    expect(expanded[levelKey(SERVER, ROOT, "a/c")]).toBe(true);
    expect(expanded[levelKey(SERVER, ROOT, "docs")]).toBe(true);
  });

  it("stops at the directory budget", async () => {
    const many = Array.from({ length: MAX_EXPAND_DIRS + 20 }, (_, i) => dir(`d${i}`, `d${i}`));
    seed({ "": many });
    await expandAllRemote(ROOT);
    const expanded = Object.keys(useRemoteBrowserStore.getState().expanded);
    expect(expanded.length).toBeLessThanOrEqual(MAX_EXPAND_DIRS);
  });

  it("does nothing without a server", async () => {
    useRemoteBrowserStore.setState({ serverId: null });
    await expandAllRemote(ROOT);
    expect(browse.loadLevel).not.toHaveBeenCalled();
  });
});

describe("collapseAllRemote", () => {
  it("folds every folder", () => {
    useRemoteBrowserStore.setState({ expanded: { a: true, b: true } });
    collapseAllRemote();
    expect(useRemoteBrowserStore.getState().expanded).toEqual({});
  });
});

describe("toggleShowAllRemote", () => {
  it("flips the listing, drops the cached levels and reloads the root", async () => {
    useRemoteBrowserStore.setState({
      levels: { [levelKey(SERVER, ROOT, "")]: { status: "ready", entries: [dir("a", "a")] } },
      expanded: { [levelKey(SERVER, ROOT, "a")]: true },
    });
    seed({ "": [] });
    await toggleShowAllRemote(ROOT);
    const state = useRemoteBrowserStore.getState();
    expect(state.showAllFiles).toBe(true);
    expect(state.levels[levelKey(SERVER, ROOT, "a")]).toBeUndefined();
    expect(browse.loadLevel).toHaveBeenCalledWith(ROOT, "", true);

    await toggleShowAllRemote(ROOT);
    expect(useRemoteBrowserStore.getState().showAllFiles).toBe(false);
  });
});
