/**
 * RemoteFindBar — find inside a document served by another Mac.
 *
 * Purpose: the remote window replaces the local EditorArea, so the global
 * FindBar (which lives in that area's bottom lane) is not mounted at all.
 * This bar gives the remote surface the same find experience: ⌘F opens it,
 * the shared search slice holds the query and the mode flags, Enter / ⇧Enter
 * walk the matches, Escape closes.
 *
 * It is deliberately find-only. Replacing text belongs to an editor, and a
 * rendered remote document has no editable text; when the remote document is
 * opened for editing, the save path is the editor's, not the find bar's.
 *
 * @coordinates-with useRemoteFind.ts — matching against the viewer's DOM
 * @coordinates-with components/RemoteBrowser/RemoteShell.tsx — mounts it
 * @module components/RemoteBrowser/RemoteFindBar
 */

import { useCallback, useEffect, useRef } from "react";
import { Search, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUIStore } from "@/stores/uiStore";
import { useImeComposition } from "@/hooks/useImeComposition";
import { ICON_SM } from "@/utils/iconSizes";
import {
  FindBarField,
  FindBarNavigation,
  FindBarToggles,
} from "@/components/FindBar/FindBarControls";
import { hasCurrentMatch, useFindBarKeyboard } from "@/components/FindBar/useFindBarKeyboard";
import { useFindBarFocus } from "@/components/FindBar/useFindBarFocus";
import { preventSelectAllOnButtons } from "@/components/FindBar/preventSelectAllOnButtons";
import "@/components/FindBar/FindBar.css";
import "./remote-find.css";

export function RemoteFindBar() {
  const { t } = useTranslation("editor");
  const isOpen = useUIStore((state) => state.search.isOpen);
  const query = useUIStore((state) => state.search.query);
  const matchCount = useUIStore((state) => state.search.matchCount);
  const currentIndex = useUIStore((state) => state.search.currentIndex);

  const ime = useImeComposition();
  const findInputRef = useRef<HTMLInputElement>(null);
  useFindBarFocus(isOpen, findInputRef);

  // The shared search slice displaces the status bar when it opens (the
  // local bar's lane owns that strip). Remote has no status bar, but the
  // displacement is global, so closing — or leaving remote with the bar up —
  // has to give it back.
  const handleClose = useCallback(() => {
    useUIStore.getState().searchClose();
    if (!useUIStore.getState().universalToolbarVisible) {
      useUIStore.getState().restoreStatusBar();
    }
  }, []);

  useEffect(() => () => useUIStore.getState().restoreStatusBar(), []);

  // No replace field: Tab stays in the find input, so it is its own target.
  const { handleFindKeyDown } = useFindBarKeyboard({
    ime,
    findInputRef,
    replaceInputRef: findInputRef,
    onClose: handleClose,
  });

  if (!isOpen) return null;

  const hasMatches = hasCurrentMatch({ matchCount, currentIndex });
  const matchDisplay = hasMatches
    ? t("findbar.matchCount", { current: currentIndex + 1, total: matchCount })
    : matchCount === 0 && query
      ? t("findbar.noResults")
      : "";

  return (
    <div className="find-bar remote-find" onKeyDown={preventSelectAllOnButtons}>
      <div className="find-bar-row">
        <FindBarToggles />
        <FindBarField
          inputRef={findInputRef}
          icon={<Search className="find-bar-icon" size={ICON_SM} />}
          placeholder={t("findbar.find.placeholder")}
          label={t("findbar.find.label")}
          value={query}
          onChange={(e) => useUIStore.getState().searchSetQuery(e.target.value)}
          onKeyDown={handleFindKeyDown}
          ime={ime}
        />
        <FindBarNavigation hasMatches={hasMatches} matchDisplay={matchDisplay} />
        <button
          type="button"
          className="vm-icon-btn vm-icon-btn--sm find-bar-close"
          onClick={handleClose}
          title={t("findbar.close")}
          aria-label={t("findbar.close")}
        >
          <X size={ICON_SM} />
        </button>
      </div>
    </div>
  );
}
