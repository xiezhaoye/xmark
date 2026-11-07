/**
 * RemoteTree — the remote file tree, one level at a time.
 *
 * Key decisions:
 *   - **Rows are the file explorer's rows**, restyled for the remote column
 *     (`remote-tree__row`, the sidebar's text size and row height), so the
 *     column reads as the same tree it replaces.
 *   - **A folder is fetched when it is first EXPANDED**, and never twice: the
 *     level lives in the store keyed by server + root + path.
 *   - **A folder the server marks unavailable** still lists (the server says
 *     it is missing; the user may have unshared it) and says so.
 *   - **The list/columns preference is the local explorer's** (one setting),
 *     and so is its shape: a list shows name / modified / size with sortable
 *     headers, while the columns view is the indented tree. The server already
 *     sends size and mtime with each level, so sorting needs no request.
 *   - Files carry their kind as an icon and never open anything that writes:
 *     a click only sets the document the viewer shows.
 *
 * @coordinates-with stores/remoteBrowserStore.ts — the cached levels
 * @coordinates-with components/RemoteBrowser/RemoteShell.tsx — the caller
 * @module components/RemoteBrowser/RemoteTree
 */

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, FileCode, FileText, Folder, Image as ImageIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { levelKey, useRemoteBrowserStore } from "@/stores/remoteBrowserStore";
import { loadLevel } from "@/services/remoteServers/browse";
import type { RemoteTreeEntry } from "@/services/remoteServers/client";
import { useSettingsStore } from "@/stores/settingsStore";
import { FILE_META_EMPTY, formatFileModified, formatFileSize } from "@/utils/fileMeta";
import { RemoteError } from "./RemoteChrome";

/**
 * A row's kind as its icon. A stable module-level COMPONENT, not a factory that
 * returns one: building a component inside the render (`const Icon =
 * iconFor(kind)`) hands React a new component type every render, which
 * remounts the subtree instead of updating it.
 */
function EntryIcon({ kind }: { kind: RemoteTreeEntry["kind"] }) {
  const props = { size: 14, "aria-hidden": true, className: "remote-tree__icon" } as const;
  switch (kind) {
    case "dir":
      return <Folder {...props} />;
    case "image":
      return <ImageIcon {...props} />;
    case "text":
      return <FileCode {...props} />;
    default:
      return <FileText {...props} />;
  }
}

export type RemoteSortKey = "name" | "modified" | "size";
export type RemoteSortDirection = "asc" | "desc";

const COLUMNS: ReadonlyArray<{
  key: RemoteSortKey;
  label: "explorer.name" | "explorer.modified" | "explorer.size";
  title: "explorer.sortByName" | "explorer.sortByModified" | "explorer.sortBySize";
}> = [
  { key: "name", label: "explorer.name", title: "explorer.sortByName" },
  { key: "modified", label: "explorer.modified", title: "explorer.sortByModified" },
  { key: "size", label: "explorer.size", title: "explorer.sortBySize" },
];

/** Folders first in every order, then the key; missing values sort last. */
function sortEntries(
  entries: RemoteTreeEntry[],
  key: RemoteSortKey,
  direction: RemoteSortDirection,
): RemoteTreeEntry[] {
  const sign = direction === "asc" ? 1 : -1;
  const byName = (a: RemoteTreeEntry, b: RemoteTreeEntry) =>
    a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
  return [...entries].sort((a, b) => {
    const aDir = a.kind === "dir";
    const bDir = b.kind === "dir";
    if (aDir !== bDir) return aDir ? -1 : 1;
    if (key === "name") return byName(a, b) * sign;
    const left = key === "modified" ? (a.mtime ?? null) : aDir ? null : (a.size ?? null);
    const right = key === "modified" ? (b.mtime ?? null) : bDir ? null : (b.size ?? null);
    if (left === null || right === null) {
      if (left === right) return byName(a, b);
      return left === null ? 1 : -1;
    }
    if (left === right) return byName(a, b);
    return (left - right) * sign;
  });
}

/** The list view's header — the same three tracks as a row. */
function RemoteListHeader({
  sortKey,
  direction,
  onSort,
}: {
  sortKey: RemoteSortKey;
  direction: RemoteSortDirection;
  onSort: (key: RemoteSortKey) => void;
}) {
  const { t } = useTranslation("sidebar");
  return (
    <div className="remote-tree__list-header" role="row">
      {COLUMNS.map((column) => {
        const active = column.key === sortKey;
        return (
          <div
            key={column.key}
            role="columnheader"
            className={active ? "remote-tree__list-cell remote-tree__list-cell--active" : "remote-tree__list-cell"}
            aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}
          >
            <button
              type="button"
              className="remote-tree__list-btn"
              title={t(column.title)}
              onClick={() => onSort(column.key)}
            >
              <span>{t(column.label)}</span>
              {active && (direction === "asc" ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)}
            </button>
          </div>
        );
      })}
    </div>
  );
}

interface LevelProps {
  rootId: string;
  path: string;
  /** Depth, for the indent only — the DOM nesting is shallow by design. */
  depth: number;
  listMode: boolean;
  sortKey: RemoteSortKey;
  direction: RemoteSortDirection;
}

function Level({ rootId, path, depth, listMode, sortKey, direction }: LevelProps) {
  const { t } = useTranslation("sidebar");
  const serverId = useRemoteBrowserStore((s) => s.serverId ?? "");
  const key = levelKey(serverId, rootId, path);
  const level = useRemoteBrowserStore((s) => s.levels[key]);

  if (!level || level.status === "loading") {
    return <p className="remote-tree__hint">{t("remote.loading")}</p>;
  }
  if (level.status === "error") {
    return <RemoteError message={level.message} onRetry={() => void loadLevel(rootId, path, true)} />;
  }
  if (level.entries.length === 0) {
    return <p className="remote-tree__hint">{t("remote.emptyFolder")}</p>;
  }
  return (
    <ul className="remote-tree__level" role="group">
      {sortEntries(level.entries, sortKey, direction).map((entry, index) => (
        <Node
          key={`${entry.relPath}:${index}`}
          entry={entry}
          rootId={rootId}
          depth={depth}
          listMode={listMode}
          sortKey={sortKey}
          direction={direction}
        />
      ))}
    </ul>
  );
}

function Node({
  entry,
  rootId,
  depth,
  listMode,
  sortKey,
  direction,
}: {
  entry: RemoteTreeEntry;
  rootId: string;
  depth: number;
  listMode: boolean;
  sortKey: RemoteSortKey;
  direction: RemoteSortDirection;
}) {
  const serverId = useRemoteBrowserStore((s) => s.serverId ?? "");
  const key = levelKey(serverId, rootId, entry.relPath);
  const expanded = useRemoteBrowserStore((s) => s.expanded[key] === true);
  const doc = useRemoteBrowserStore((s) => s.doc);
  const isDir = entry.kind === "dir";
  const active = !isDir && doc?.rootId === rootId && doc.relPath === entry.relPath;
  const indent = { paddingLeft: `calc(${depth} * var(--space-3) + var(--space-1-5))` };

  const toggle = () => {
    const store = useRemoteBrowserStore.getState();
    const next = !expanded;
    store.setExpanded(key, next);
    if (next) void loadLevel(rootId, entry.relPath);
  };

  const open = () => {
    if (isDir) {
      toggle();
      return;
    }
    const store = useRemoteBrowserStore.getState();
    store.openDoc({ rootId, relPath: entry.relPath, kind: entry.kind });
  };

  const main = (
    <>
      {isDir ? (
        expanded ? (
          <ChevronDown size={12} aria-hidden="true" />
        ) : (
          <ChevronRight size={12} aria-hidden="true" />
        )
      ) : (
        <span className="remote-tree__arrow" />
      )}
      <EntryIcon kind={entry.kind} />
      <span className="remote-tree__name">{entry.name}</span>
    </>
  );

  return (
    <li className="remote-tree__node">
      <button
        type="button"
        className={`remote-tree__row${listMode ? " remote-tree__row--list" : ""}${active ? " remote-tree__row--active" : ""}`}
        // The indent belongs to the name cell in list mode, or every column
        // would shift with depth.
        style={listMode ? undefined : indent}
        onClick={open}
        aria-expanded={isDir ? expanded : undefined}
        aria-current={active ? "true" : undefined}
        title={entry.relPath}
      >
        {listMode ? (
          <>
            <span className="remote-tree__name-cell" style={indent}>{main}</span>
            <span className="remote-tree__modified">{formatFileModified(entry.mtime)}</span>
            <span className="remote-tree__size">
              {isDir ? FILE_META_EMPTY : formatFileSize(entry.size)}
            </span>
          </>
        ) : (
          main
        )}
      </button>
      {isDir && expanded && (
        <Level
          rootId={rootId}
          path={entry.relPath}
          depth={depth + 1}
          listMode={listMode}
          sortKey={sortKey}
          direction={direction}
        />
      )}
    </li>
  );
}

export interface RemoteTreeProps {
  rootId: string;
  available: boolean;
}

/** One folder's tree, starting at its root. */
export function RemoteTree({ rootId, available }: RemoteTreeProps) {
  const { t } = useTranslation("sidebar");
  const serverId = useRemoteBrowserStore((s) => s.serverId ?? "");
  const key = levelKey(serverId, rootId, "");
  const level = useRemoteBrowserStore((s) => s.levels[key]);
  const listMode = useSettingsStore((state) => (state.general.fileExplorerView ?? "columns") === "list");
  const [sort, setSort] = useState<{ key: RemoteSortKey; direction: RemoteSortDirection }>({
    key: "name",
    direction: "asc",
  });

  // The root level is requested once per server+root: the store keeps it, so a
  // remount, a re-expand or a document switch never refetches it.
  useEffect(() => {
    if (level === undefined) void loadLevel(rootId, "");
  }, [level, rootId]);

  const onSort = (next: RemoteSortKey) => {
    setSort((current) =>
      current.key === next
        ? { key: next, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key: next, direction: "asc" },
    );
  };

  return (
    <div className="remote-tree">
      {!available && <p className="remote-tree__hint">{t("remote.unavailableFolder")}</p>}
      {listMode && <RemoteListHeader sortKey={sort.key} direction={sort.direction} onSort={onSort} />}
      <Level
        rootId={rootId}
        path=""
        depth={0}
        listMode={listMode}
        sortKey={sort.key}
        direction={sort.direction}
      />
    </div>
  );
}
