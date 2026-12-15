/**
 * editorToolbarHost — the window-chrome slot the editor's control row is
 * portalled into.
 *
 * Purpose: the type-size and view-mode controls belong in the chrome strip at
 * the very top of the window, not floating over the document's first line. The
 * surfaces that OWN those controls (markdown reads the global ui flags,
 * split-pane formats read the per-tab `viewMode`) cannot themselves live in the
 * title bar, so they render the row and a portal moves it into a host element
 * the title bar publishes.
 *
 * Key decisions:
 *   - **A module-level registry, not React context.** The host registers from a
 *     `ref` callback, which runs during the title bar's commit — after the
 *     provider above it has rendered. Share it through context and the slot
 *     either renders a frame too early (no host, fallback row flashes on screen)
 *     or the whole shell re-renders to learn about one DOM node. A tiny external
 *     store re-renders only the slots, and only when the node actually changes.
 *   - **One host per window.** Each Tauri window is its own JS context, so a
 *     module singleton is the window's chrome, not a global.
 *   - **It lives with the chrome, not with the editor.** The title bar publishes
 *     a slot; the editor fills it. Splitting it the other way made every title
 *     bar import the editor's whole module graph — its stores included — which
 *     is both backwards and enough to break windows that never mount an editor.
 *   - **Null means "no chrome here"** (Windows/Linux), which is a real state the
 *     slot answers with an in-flow row rather than with nothing: those platforms
 *     must keep the controls they had.
 *
 * @coordinates-with TitleBar.tsx — renders the slot element and publishes it
 * @coordinates-with components/Editor/EditorToolbar/EditorToolbarSlot.tsx — consumes it
 * @module components/TitleBar/editorToolbarHost
 */
import { useSyncExternalStore } from "react";

let host: HTMLElement | null = null;
const listeners = new Set<() => void>();

/** Publish the chrome slot's element (`null` when it unmounts). */
export function setEditorToolbarHost(node: HTMLElement | null): void {
  if (host === node) return;
  host = node;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The current host element, or null when this window draws no chrome.
 * Server snapshot is null: nothing here is rendered before hydration, and a
 * host node is not serialisable anyway.
 */
export function useEditorToolbarHost(): HTMLElement | null {
  return useSyncExternalStore(
    subscribe,
    () => host,
    () => null,
  );
}
