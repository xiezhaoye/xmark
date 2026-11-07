/**
 * ExplorerViewToggle — the list / columns switch shared by this Mac's file
 * explorer and a remote server's tree.
 *
 * Purpose: one persisted preference (`general.fileExplorerView`) decides how
 * both surfaces draw a folder, so a reader who prefers Finder's list view does
 * not have to set it twice — and a remote column never contradicts the local
 * one.
 *
 * @coordinates-with components/Sidebar/FileExplorer/* — the local list view
 * @coordinates-with components/RemoteBrowser/RemoteTree.tsx — the remote one
 * @module components/shared/ExplorerViewToggle
 */

import { Columns3, List } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSettingsStore } from "@/stores/settingsStore";
import { ICON_SM } from "@/utils/iconSizes";
import "./explorer-view-toggle.css";

export type ExplorerView = "columns" | "list";

export function ExplorerViewToggle() {
  const { t } = useTranslation("sidebar");
  const view = useSettingsStore((state) => state.general.fileExplorerView ?? "columns");
  const setView = (next: ExplorerView) =>
    useSettingsStore.getState().updateGeneralSetting("fileExplorerView", next);

  return (
    <div className="explorer-view-toggle" role="group" aria-label={t("explorer.viewStyle")}>
      <button
        type="button"
        className={view === "list" ? "explorer-view-toggle__btn explorer-view-toggle__btn--active" : "explorer-view-toggle__btn"}
        aria-pressed={view === "list"}
        title={t("explorer.viewList")}
        aria-label={t("explorer.viewList")}
        onClick={() => setView("list")}
      >
        <List size={ICON_SM} aria-hidden />
      </button>
      <button
        type="button"
        className={view === "columns" ? "explorer-view-toggle__btn explorer-view-toggle__btn--active" : "explorer-view-toggle__btn"}
        aria-pressed={view === "columns"}
        title={t("explorer.viewColumns")}
        aria-label={t("explorer.viewColumns")}
        onClick={() => setView("columns")}
      >
        <Columns3 size={ICON_SM} aria-hidden />
      </button>
    </div>
  );
}
