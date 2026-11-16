/**
 * Pairing learning: the server's advertised LAN address is remembered, and a
 * dead active address falls back to the paired host once.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useRemoteBrowserStore } from "@/stores/remoteBrowserStore";
import { useRemoteServersStore, type RemoteServer } from "@/stores/remoteServersStore";
import { loadGroups } from "./browse";

const client = vi.hoisted(() => ({
  remoteWorkspaces: vi.fn(),
  remoteAsset: vi.fn(),
  remoteFile: vi.fn(),
  remoteTree: vi.fn(),
  remoteWriteFile: vi.fn(),
  remoteCreateEntry: vi.fn(),
  classifyRemoteFailure: vi.fn(() => "network"),
  remoteFailureKey: vi.fn(() => "remote.network"),
}));
vi.mock("./client", () => client);
vi.mock("@/i18n", () => ({ default: { t: (key: string) => key } }));

const PAIRED = "100.106.31.11";
const LAN = "192.168.199.209";
const SERVER: RemoteServer = { id: "s1", name: "Studio", host: PAIRED, port: 8740, token: "t".repeat(32) };
const GROUPS = [{ id: "g", name: "Work", folders: [] }];

beforeEach(() => {
  vi.clearAllMocks();
  client.classifyRemoteFailure.mockReturnValue("network");
  useRemoteServersStore.setState({ servers: [SERVER], corrupt: false });
  useRemoteBrowserStore.setState({
    serverId: "s1",
    connection: { host: PAIRED, port: 8740, token: SERVER.token },
    fallbackHost: PAIRED,
    groups: [],
    groupsStatus: "idle",
    groupsMessage: null,
    levels: {},
    expanded: {},
  });
});

describe("loadGroups and the LAN address", () => {
  it("learns and remembers the server's LAN address", async () => {
    client.remoteWorkspaces.mockResolvedValueOnce({ groups: GROUPS, addresses: [LAN] });
    await loadGroups();
    expect(useRemoteBrowserStore.getState().groups).toEqual(GROUPS);
    expect(useRemoteServersStore.getState().serverAt("s1")?.lanHost).toBe(LAN);
  });

  it("keeps an existing LAN address when the server reports none (older build)", async () => {
    useRemoteServersStore.setState({ servers: [{ ...SERVER, lanHost: LAN }] });
    client.remoteWorkspaces.mockResolvedValueOnce({ groups: GROUPS, addresses: [] });
    await loadGroups();
    expect(useRemoteServersStore.getState().serverAt("s1")?.lanHost).toBe(LAN);
  });

  it("switches to the paired host once when the active LAN address stops answering", async () => {
    useRemoteServersStore.setState({ servers: [{ ...SERVER, lanHost: LAN }] });
    useRemoteBrowserStore.setState({
      connection: { host: LAN, port: 8740, token: SERVER.token },
      fallbackHost: PAIRED,
    });
    client.remoteWorkspaces
      .mockRejectedValueOnce(new Error("host unreachable"))
      .mockResolvedValueOnce({ groups: GROUPS, addresses: [LAN] });
    await loadGroups();
    expect(client.remoteWorkspaces).toHaveBeenCalledTimes(2);
    expect(client.remoteWorkspaces.mock.calls[1][0].host).toBe(PAIRED);
    expect(useRemoteBrowserStore.getState().connection?.host).toBe(PAIRED);
  });
});
