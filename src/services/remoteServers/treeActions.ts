/**
 * Bulk actions for the remote tree: expand everything, fold everything, and
 * change what the server lists.
 *
 * The local explorer has one fully-loaded tree, so "expand all" is a state
 * change. The remote tree is lazy — one request per folder — so expanding all
 * is a bounded walk: it loads each folder level once, breadth first, and stops
 * at MAX_EXPAND_DIRS so one click on a deep workspace cannot fire thousands of
 * requests over Tailscale. Folded state is local and instant.
 *
 * "Show all files" changes the REQUEST, not a client filter: the server is the
 * only side that can see entries the viewer does not handle, so the loaded
 * levels are dropped and the root is fetched again with the new answer.
 *
 * @coordinates-with stores/remoteBrowserStore.ts — levels, expanded, showAllFiles
 * @coordinates-with services/remoteServers/browse.ts — loadLevel
 * @module services/remoteServers/treeActions
 */

import { levelKey, useRemoteBrowserStore } from "@/stores/remoteBrowserStore";
import { loadLevel } from "./browse";

/** Folder levels one "expand all" may load. */
export const MAX_EXPAND_DIRS = 200;

export async function expandAllRemote(rootId: string): Promise<void> {
  const serverId = useRemoteBrowserStore.getState().serverId;
  if (!serverId) return;
  const queue: string[] = [""];
  let budget = MAX_EXPAND_DIRS;
  while (queue.length > 0 && budget > 0) {
    const dir = queue.shift() as string;
    await loadLevel(rootId, dir);
    const level = useRemoteBrowserStore.getState().levels[levelKey(serverId, rootId, dir)];
    if (!level || level.status !== "ready") continue;
    for (const entry of level.entries) {
      if (entry.kind !== "dir") continue;
      if (budget <= 0) break;
      budget -= 1;
      const key = levelKey(serverId, rootId, entry.relPath);
      useRemoteBrowserStore.getState().setExpanded(key, true);
      queue.push(entry.relPath);
    }
  }
}

export function collapseAllRemote(): void {
  useRemoteBrowserStore.getState().collapseAll();
}

/** Flip the listing, forget the levels fetched under the old one, reload the root. */
export async function toggleShowAllRemote(rootId: string): Promise<void> {
  const store = useRemoteBrowserStore.getState();
  store.setShowAllFiles(!store.showAllFiles);
  store.resetTree();
  await loadLevel(rootId, "", true);
}
