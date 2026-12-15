/**
 * SplitPaneFrame — the split-pane editor's layout, and nothing else.
 *
 * Purpose: own the DOM structure every split-pane surface shares — banner,
 * header row, then the source | resize | preview body — so the structure can
 * be rendered by itself. SplitPaneEditor fills the slots; the real-engine
 * geometry test (splitPaneLayout.webkit.test.tsx) renders THIS component, so
 * it measures the production layout rather than a hand-built copy of it.
 *
 * Key decisions:
 *   - The type-size / view-mode / share row is NOT part of the frame's own
 *     chrome any more: the surface hands it a slot (EditorToolbarSlot) that
 *     portals the row into the window's title bar, so the controls sit in the
 *     always-visible strip at the very top instead of over the panes. The frame
 *     renders whatever node it is given, in flow, which is also where the row
 *     belongs on platforms without a chrome strip.
 *   - The floating overlay is left for the read-only actions only: one pill on
 *     the left, zero layout height, nothing over the reading area at rest.
 *   - A slot left undefined renders nothing, so a source-only or preview-only
 *     mode is the same component with one pane slot empty.
 *
 * @coordinates-with SplitPaneEditor.tsx — fills the slots
 * @coordinates-with split-pane-editor.css — the layout's styles
 * @module components/Editor/SplitPaneEditor/SplitPaneFrame
 */

import type { CSSProperties, ReactNode } from "react";
import "./split-pane-editor.css";

export interface SplitPaneFrameProps {
  ariaLabel: string;
  formatId: string;
  /** Share of the body width the source pane takes, 0..1. */
  sourceFraction: number;
  /** Full-width notice above everything (the read-only banner). */
  banner?: ReactNode;
  /** The control row (portalled to the chrome strip where one exists). */
  toolbar?: ReactNode;
  /** Left slot of the floating overlay (read-only actions). */
  leftControls?: ReactNode;
  source?: ReactNode;
  resizeHandle?: ReactNode;
  preview?: ReactNode;
  /** Style for the preview column — the reading zoom sets a custom property here. */
  previewStyle?: CSSProperties;
}

export function SplitPaneFrame({
  ariaLabel,
  formatId,
  sourceFraction,
  toolbar,
  leftControls,
  source,
  resizeHandle,
  preview,
  previewStyle,
}: SplitPaneFrameProps) {
  return (
    <div
      className="split-pane-editor"
      role="group"
      aria-label={ariaLabel}
      data-format-id={formatId}
      style={{ "--split-pane-source-fraction": String(sourceFraction) } as CSSProperties}
    >
      {/* In flow by construction, but on macOS this node portals itself into
          the title bar and leaves no box behind. */}
      {toolbar}
      {/* The read-only actions still float: one pill on the left, zero layout
          height, so the panes keep the whole reading area. */}
      {leftControls !== undefined && (
        <div className="editor-overlay">
          <div className="editor-overlay__left">{leftControls}</div>
        </div>
      )}
      {/* Row body: source | resize | preview. Separated from the banner and the
          header so both span full width on top — the editor is a column, the
          body is the row. */}
      <div className="split-pane-editor__body">
        {source !== undefined && <div className="split-pane-editor__source">{source}</div>}
        {resizeHandle}
        {preview !== undefined && (
          <div className="split-pane-editor__preview" style={previewStyle}>
            {preview}
          </div>
        )}
      </div>
    </div>
  );
}
