/**
 * The remote browser's data loading: groups, one tree level at a time, a
 * document, an image — the writes (an edited document saved back, an empty
 * file or folder created), and the bulk tree actions' loader.
 *
 * Purpose: keep every `invoke` out of the components, so a render never has a
 * side effect and a failure always becomes a message a panel can show. Each
 * load is guarded by the store's `seq`, so an answer that arrives after the
 * user moved on (another folder, another server) is dropped.
 *
 * @coordinates-with stores/remoteBrowserStore.ts — the state these fill
 * @coordinates-with components/RemoteBrowser/RemoteShell.tsx — the caller
 * @module services/remoteServers/browse
 */

import { useRemoteBrowserStore, levelKey } from "@/stores/remoteBrowserStore";
import { useRemoteServersStore } from "@/stores/remoteServersStore";
import {
  classifyRemoteFailure,
  remoteAsset,
  remoteFile,
  remoteFailureKey,
  remoteCreateEntry,
  remoteTree,
  remoteWorkspaces,
  remoteWriteFile,
  type RemoteAsset,
  type RemoteConnection,
  type RemoteFile,
  type RemoteWriteResult,
} from "./client";
import i18n from "@/i18n";

/** The message a user reads for a failure, from the shared vocabulary. */
export function failureText(error: unknown): string {
  return i18n.t(`settings:${remoteFailureKey(classifyRemoteFailure(error))}`);
}

/**
 * Run one request against the active address; if that address stops answering
 * (a Mac that left the house, a DHCP change), switch to the paired Tailscale
 * host once and retry. The switch is written to the store, so the next request
 * starts there instead of paying the failure again.
 */
async function withFallback<T>(run: (connection: RemoteConnection) => Promise<T>): Promise<T> {
  const state = useRemoteBrowserStore.getState();
  const connection = state.connection;
  if (!connection) throw new Error("not connected to a server");
  try {
    return await run(connection);
  } catch (error) {
    const kind = classifyRemoteFailure(error);
    const fallback = state.fallbackHost;
    if ((kind === "network" || kind === "timeout") && fallback && connection.host !== fallback) {
      const next = { ...connection, host: fallback };
      useRemoteBrowserStore.getState().setConnection(next);
      return run(next);
    }
    throw error;
  }
}

/** Load the groups (and each group's folders) for the open server. */
export async function loadGroups(): Promise<void> {
  const { connection, serverId, setGroups, setGroupsStatus } = useRemoteBrowserStore.getState();
  if (!connection) return;
  setGroupsStatus("loading");
  try {
    const reply = await withFallback((conn) => remoteWorkspaces(conn));
    // A server switch while this was in flight owns the store now.
    if (useRemoteBrowserStore.getState().serverId !== serverId) return;
    setGroups(reply.groups);
    // The server told us where it lives on the LAN; prefer that next time.
    const activeHost = useRemoteBrowserStore.getState().connection?.host ?? connection.host;
    const lan = reply.addresses?.find((address) => address === activeHost) ?? reply.addresses?.[0];
    if (serverId && lan) {
      const server = useRemoteServersStore.getState().serverAt(serverId);
      if (server && server.lanHost !== lan) {
        useRemoteServersStore.getState().setLanHost(serverId, lan);
      }
    }
  } catch (error) {
    if (useRemoteBrowserStore.getState().serverId !== serverId) return;
    setGroupsStatus("error", failureText(error));
  }
}

/**
 * Load one directory level. Called when a folder is expanded, and once for the
 * selected folder's own level. A level already `ready` is not refetched.
 */
export async function loadLevel(rootId: string, path: string, force = false): Promise<void> {
  const state = useRemoteBrowserStore.getState();
  const { connection, serverId, levels, setLevel } = state;
  if (!connection || !serverId) return;
  const key = levelKey(serverId, rootId, path);
  if (!force && levels[key]?.status === "ready") return;
  setLevel(key, { status: "loading" });
  try {
    // The reader's "show all files" reaches the server: only it can list the
    // entries the viewer cannot open, and listing them is what the toggle means.
    const tree = await withFallback((conn) =>
      remoteTree(conn, rootId, path, useRemoteBrowserStore.getState().showAllFiles),
    );
    if (useRemoteBrowserStore.getState().serverId !== serverId) return;
    setLevel(key, { status: "ready", entries: tree.entries });
  } catch (error) {
    if (useRemoteBrowserStore.getState().serverId !== serverId) return;
    setLevel(key, { status: "error", message: failureText(error) });
  }
}

/** A document's text, or null when the load was superseded. */
export async function loadDocument(rootId: string, relPath: string): Promise<RemoteFile | null> {
  const { connection, serverId } = useRemoteBrowserStore.getState();
  if (!connection || !serverId) return null;
  // Take a staleness token WITHOUT touching `doc`. Writing `kind: "loading"`
  // here unmounts the very viewer that asked for the read (`MainRegion` gates
  // on `doc.kind !== "loading"`), and its remount asks again — a read loop
  // that never paints a document.
  const seq = useRemoteBrowserStore.getState().seq + 1;
  useRemoteBrowserStore.setState({ seq });
  try {
    const file = await withFallback((conn) => remoteFile(conn, rootId, relPath));
    const now = useRemoteBrowserStore.getState();
    if (now.serverId !== serverId || now.seq !== seq) return null;
    useRemoteBrowserStore.setState({ doc: { rootId, relPath, kind: file.kind } });
    return file;
  } catch (error) {
    const now = useRemoteBrowserStore.getState();
    if (now.serverId !== serverId || now.seq !== seq) return null;
    useRemoteBrowserStore.setState({ doc: { rootId, relPath, kind: "error" } });
    throw error;
  }
}

/** Create an empty file or a folder, then reload the directory it landed in. */
export async function createEntry(
  rootId: string,
  dir: string,
  name: string,
  kind: "file" | "dir",
): Promise<void> {
  await withFallback((conn) => remoteCreateEntry(conn, rootId, dir, name, kind));
  await loadLevel(rootId, dir, true);
}

/** Write an edited remote document back. Throws with the same failure vocabulary. */
export async function saveDocument(
  rootId: string,
  relPath: string,
  text: string,
): Promise<RemoteWriteResult> {
  return withFallback((conn) => remoteWriteFile(conn, rootId, relPath, text));
}

/** An image's bytes, ready for a blob URL. */
export async function loadImage(rootId: string, relPath: string): Promise<RemoteAsset | null> {
  if (!useRemoteBrowserStore.getState().connection) return null;
  return withFallback((connection) => remoteAsset(connection, rootId, relPath));
}
