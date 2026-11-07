/**
 * The list view's column header — name / modified / size, each a sort button.
 *
 * Purpose: a header that sorts the level(s) below it. It is a grid with the
 * same three tracks as a list row, so the labels sit over their values; the
 * active column carries `aria-sort`, which is the only place a screen reader
 * can learn the order.
 *
 * @coordinates-with FileExplorer.tsx — owns the sort state
 * @module components/Sidebar/FileExplorer/FileExplorerListHeader
 */

import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ExplorerSortKey, SortDirection } from "./sortFileNodes";

export interface FileExplorerListHeaderProps {
  sortKey: ExplorerSortKey;
  direction: SortDirection;
  onSort: (key: ExplorerSortKey) => void;
}

const COLUMNS: ReadonlyArray<{
  key: ExplorerSortKey;
  label: "explorer.name" | "explorer.modified" | "explorer.size";
  title: "explorer.sortByName" | "explorer.sortByModified" | "explorer.sortBySize";
}> = [
  { key: "name", label: "explorer.name", title: "explorer.sortByName" },
  { key: "modified", label: "explorer.modified", title: "explorer.sortByModified" },
  { key: "size", label: "explorer.size", title: "explorer.sortBySize" },
];

export function FileExplorerListHeader({ sortKey, direction, onSort }: FileExplorerListHeaderProps) {
  const { t } = useTranslation("sidebar");
  return (
    <div className="file-explorer-list-header" role="row">
      {COLUMNS.map((column) => {
        const active = column.key === sortKey;
        return (
          <div
            key={column.key}
            role="columnheader"
            className={active ? "file-explorer-list-header__cell file-explorer-list-header__cell--active" : "file-explorer-list-header__cell"}
            aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}
          >
            <button
              type="button"
              className="file-explorer-list-header__btn"
              title={t(column.title)}
              onClick={() => onSort(column.key)}
            >
              <span>{t(column.label)}</span>
              {active && (direction === "asc" ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />)}
            </button>
          </div>
        );
      })}
    </div>
  );
}
