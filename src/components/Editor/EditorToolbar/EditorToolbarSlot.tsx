/**
 * EditorToolbarSlot — where an editor surface puts its control row.
 *
 * Purpose: one component decides where the row actually renders. With a chrome
 * strip (macOS) the children are portalled into the title bar, so the controls
 * sit at the top of the window, always visible, and never over the document.
 * Without one (Windows/Linux draw their own title bar) the same row renders
 * in flow at the top of the surface, which is where those platforms had it.
 *
 * Key decisions:
 *   - **The surface keeps ownership of its state.** A portal moves DOM, not
 *     data: the markdown surface still derives its mode from the global ui
 *     flags and split-pane formats still read the per-tab `viewMode`, so the
 *     toolbar can never disagree with the surface it controls.
 *   - **Only the focused pane contributes** (see useIsFocusedPane): a split
 *     window mounts two surfaces, and one strip must not hold two copies of the
 *     same control.
 *   - **The portal renders nothing in place.** No layout height is reserved for
 *     a row that is drawn elsewhere, which is what keeps the macOS reading area
 *     identical to before.
 *
 * @coordinates-with editorToolbarHost.ts — the registry that publishes the slot
 * @coordinates-with useIsFocusedPane.ts — the split-window guard
 * @coordinates-with components/PreviewZoom — the type-size control it carries
 * @module components/Editor/EditorToolbar/EditorToolbarSlot
 */
import { createPortal } from "react-dom";
import type { ReactNode } from "react";
import "./editor-toolbar.css";
import { useEditorToolbarHost } from "@/components/TitleBar/editorToolbarHost";
import { useIsFocusedPane } from "./useIsFocusedPane";

export function EditorToolbarSlot({ children }: { children: ReactNode }) {
  const host = useEditorToolbarHost();
  const isFocusedPane = useIsFocusedPane();
  if (!isFocusedPane) return null;

  const row = (
    <div className={host ? "editor-toolbar" : "editor-toolbar editor-toolbar--inline"}>
      {children}
    </div>
  );
  return host ? createPortal(row, host) : row;
}
