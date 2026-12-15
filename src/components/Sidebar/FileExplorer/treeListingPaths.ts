/**
 * Tree listing paths — rebuild each node's absolute path from the wire form.
 *
 * Purpose: `list_directory_tree` sends the root once (as the prefix its
 *   top-level children's paths start with) and only a name per node, so a
 *   20k-node workspace does not repeat its root path 20k times over IPC. This
 *   turns that wire form back into the `TreeListing` the explorer works with,
 *   every node carrying its absolute path.
 *
 * Key decisions:
 *   - The paths are rebuilt EXACTLY as the Rust walker's `Path::join` spells
 *     them: a top-level child is `rootPrefix + name` (the prefix already ends
 *     however `join` ends the root — "/" for a filesystem root, a backslash on
 *     Windows), and a nested child is `parent + separator + name`. Node ids are
 *     compared with open documents' paths, so a respelled path would be a
 *     different file to the explorer.
 *   - A payload without the prefix or the separator is a contract break and
 *     throws, which the explorer reports as a failed listing.
 *   - `size` / `modifiedMs` (present only when the list view asked for
 *     metadata) ride along with the rest of the node; rebuilding a path never
 *     drops them.
 *
 * @coordinates-with src-tauri/src/files/tree_walk.rs — produces the wire form
 * @coordinates-with useFileTree.ts — sole caller
 * @module components/Sidebar/FileExplorer/treeListingPaths
 */
import type { FileNode, TreeEntry, TreeListing } from "./types";

/** One node as the walker sends it: its name, never its path. */
interface WireTreeEntry {
  /** Added locally during hydration. */
  path?: string;
  name: string;
  isDirectory: boolean;
  isHidden: boolean;
  unreadable?: boolean;
  size?: number;
  modifiedMs?: number;
  children?: WireTreeEntry[];
}

/** The listing as the walker sends it. */
export interface WireTreeListing {
  /** What every top-level child's path starts with (the root plus its separator). */
  rootPrefix: string;
  /** The separator the walker joins a directory and a child name with. */
  separator: string;
  entries: WireTreeEntry[];
  truncated: boolean;
}

// The IPC response belongs exclusively to this scan. Fill in paths in place
// so a large listing never needs a second full set of intermediate objects.
function fillPaths(entries: WireTreeEntry[], prefix: string, separator: string): asserts entries is TreeEntry[] {
  for (const entry of entries) {
    const path = prefix + entry.name;
    entry.path = path;
    if (entry.children) fillPaths(entry.children, path + separator, separator);
  }
}

/** Consumes a fresh IPC listing. Throws on a malformed payload. */
export function withAbsolutePaths(listing: WireTreeListing): TreeListing {
  if (
    !listing ||
    typeof listing.rootPrefix !== "string" ||
    typeof listing.separator !== "string" ||
    !Array.isArray(listing.entries)
  ) {
    throw new Error("malformed tree listing: missing rootPrefix, separator or entries");
  }
  fillPaths(listing.entries, listing.rootPrefix, listing.separator);
  return { entries: listing.entries, truncated: listing.truncated };
}

/** Compare sorted visible nodes so unchanged scans can skip downstream tree rebuilds. */
export function sameFileTree(a: FileNode[], b: FileNode[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const left = a[i];
    const right = b[i];
    if (left.id !== right.id || left.name !== right.name || left.isFolder !== right.isFolder ||
        left.size !== right.size || left.modifiedMs !== right.modifiedMs) return false;
    if (left.children !== right.children &&
        (!left.children || !right.children || !sameFileTree(left.children, right.children))) return false;
  }
  return true;
}
