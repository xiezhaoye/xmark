/**
 * The explorer's list-view sort: names, modified times or sizes.
 *
 * Purpose: the tree arrives sorted by name (folders first). A list view lets
 * the reader reorder each level by date or size, so this re-sorts the nested
 * nodes — a pure transform, applied by the explorer, never inside the loader.
 *
 * Folders stay on top in every order, which is what Finder's default
 * "Keep folders on top" does and what a reader expects from a tree; a folder
 * has no file size, and mixing it into a size ranking would put every folder
 * at the top or the bottom by accident.
 *
 * @module components/Sidebar/FileExplorer/sortFileNodes
 */

import type { FileNode } from "./types";

export type ExplorerSortKey = "name" | "modified" | "size";

export type SortDirection = "asc" | "desc";

function byName(a: FileNode, b: FileNode): number {
  // Natural order: photo2 before photo10. Folders compare by their own name.
  return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
}

/** The value that orders a node for `key`; folders have no size. */
function sortValue(node: FileNode, key: ExplorerSortKey): number | null {
  if (key === "modified") return node.modifiedMs ?? null;
  if (key === "size") return node.isFolder ? null : (node.size ?? null);
  return null;
}

function compare(a: FileNode, b: FileNode, key: ExplorerSortKey, direction: SortDirection): number {
  if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
  if (key === "name") {
    const order = byName(a, b);
    return direction === "asc" ? order : -order;
  }
  const left = sortValue(a, key);
  const right = sortValue(b, key);
  // A missing value (a folder's size, an entry without metadata) sorts last
  // regardless of direction: it is not "the smallest date".
  if (left === null || right === null) {
    if (left === right) return byName(a, b);
    return left === null ? 1 : -1;
  }
  if (left === right) return byName(a, b);
  const order = left - right;
  return direction === "asc" ? order : -order;
}

/** The tree re-sorted at every level. Returns new nodes (memo-friendly). */
export function sortFileNodes(
  nodes: FileNode[],
  key: ExplorerSortKey,
  direction: SortDirection,
): FileNode[] {
  return nodes
    .map((node) =>
      node.children ? { ...node, children: sortFileNodes(node.children, key, direction) } : node,
    )
    .sort((a, b) => compare(a, b, key, direction));
}
