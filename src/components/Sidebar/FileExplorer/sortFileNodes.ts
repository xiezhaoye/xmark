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

const nameOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function byName(a: FileNode, b: FileNode): number {
  // Natural order: photo2 before photo10. Folders compare by their own name.
  return nameOrder.compare(a.name, b.name);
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

/** The tree re-sorted at every level. Copy only levels whose order or children change. */
export function sortFileNodes(
  nodes: FileNode[],
  key: ExplorerSortKey,
  direction: SortDirection,
): FileNode[] {
  let result = nodes;
  let needsSort = false;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!needsSort && i > 0 && compare(nodes[i - 1], node, key, direction) > 0) needsSort = true;
    if (!node.children) continue;
    const children = sortFileNodes(node.children, key, direction);
    if (children !== node.children) {
      if (result === nodes) result = nodes.slice();
      result[i] = { ...node, children };
    }
  }
  if (!needsSort) return result;
  if (result === nodes) result = nodes.slice();
  return result.sort((a, b) => compare(a, b, key, direction));
}
