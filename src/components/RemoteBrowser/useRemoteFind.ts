/**
 * useRemoteFind — the bridge between the shared search slice and the remote
 * viewer's DOM.
 *
 * Purpose: the local FindBar drives CodeMirror/ProseMirror through window
 * events; a remote document has neither, so this hook owns the remote half of
 * the same contract: it recomputes the matches when the bar's query or the
 * viewer's DOM changes, reports the count to the store, paints the CSS Custom
 * Highlight, and brings the current match into view.
 *
 * The store is the source of truth for "what is being searched" and "which
 * match is current" — Enter/⌘G change `currentIndex` there, and this hook only
 * reacts. Nothing here writes the query.
 *
 * @coordinates-with remoteFind.ts — matching and Range mapping
 * @coordinates-with RemoteFindBar.tsx — the UI
 * @module components/RemoteBrowser/useRemoteFind
 */

import { useEffect, useRef, useState, type RefObject } from "react";
import { useUIStore } from "@/stores/uiStore";
import { collectText, findInText, rangesForMatches, type FindOptions } from "./remoteFind";

/** The two registry names: every match, and the one the user is on. */
const ALL_HIGHLIGHT = "remote-find";
const CURRENT_HIGHLIGHT = "remote-find-current";

function clearHighlights(): void {
  if (typeof CSS === "undefined" || !CSS.highlights) return;
  CSS.highlights.delete(ALL_HIGHLIGHT);
  CSS.highlights.delete(CURRENT_HIGHLIGHT);
}

function paintHighlights(ranges: Range[], index: number): void {
  clearHighlights();
  if (typeof CSS === "undefined" || !CSS.highlights || typeof Highlight === "undefined") return;
  CSS.highlights.set(ALL_HIGHLIGHT, new Highlight(...ranges));
  const current = ranges[index];
  if (current) CSS.highlights.set(CURRENT_HIGHLIGHT, new Highlight(current));
}

/**
 * Wire the search slice to the content under `rootRef`.
 *
 * `revision` is any value that changes when the rendered document changes
 * (document path, view mode, edited text). A MutationObserver catches the
 * asynchronous arrivals — a file that finished loading, images, the markdown
 * renderer — so the count never describes the previous document.
 */
export function useRemoteFind(rootRef: RefObject<HTMLElement | null>, revision: string): void {
  const isOpen = useUIStore((state) => state.search.isOpen);
  const query = useUIStore((state) => state.search.query);
  const caseSensitive = useUIStore((state) => state.search.caseSensitive);
  const wholeWord = useUIStore((state) => state.search.wholeWord);
  const useRegex = useUIStore((state) => state.search.useRegex);
  const currentIndex = useUIStore((state) => state.search.currentIndex);

  // Bumped by the observer. A scan is O(document); coalescing to one per frame
  // keeps a burst of DOM mutations (a markdown render is many) to one walk.
  const [revisionTick, setRevisionTick] = useState(0);
  const rangesRef = useRef<Range[]>([]);
  // The query key the ranges were computed for. A new query starts at its
  // first match; a re-scan caused by DOM churn keeps the user where they were.
  const scannedKeyRef = useRef<string>("");

  useEffect(() => {
    const root = rootRef.current;
    if (!isOpen || !root) return;
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setRevisionTick((tick) => tick + 1);
      });
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [isOpen, rootRef, revision]);

  // Scan. The search root is the rendered markdown or the source pane — the
  // same choice in every mode: split shows the rendered text, which is what
  // the reader sees; HTML previews have no readable DOM at all.
  useEffect(() => {
    if (!isOpen) return;
    const options: FindOptions = { caseSensitive, wholeWord, useRegex };
    const root = rootRef.current?.querySelector<HTMLElement>(".remote-doc, .remote-source") ?? null;
    if (!root || query === "") {
      rangesRef.current = [];
      scannedKeyRef.current = "";
      clearHighlights();
      useUIStore.getState().searchSetMatches(0, -1);
      return;
    }
    const { text, spans } = collectText(root);
    const matches = findInText(text, query, options);
    rangesRef.current = rangesForMatches(spans, matches);
    const key = `${query}\u0000${caseSensitive}\u0000${wholeWord}\u0000${useRegex}`;
    const keep = scannedKeyRef.current === key;
    scannedKeyRef.current = key;
    const wanted = keep ? useUIStore.getState().search.currentIndex : 0;
    const index = matches.length === 0 ? -1 : Math.min(Math.max(wanted, 0), matches.length - 1);
    useUIStore.getState().searchSetMatches(matches.length, index);
  }, [isOpen, query, caseSensitive, wholeWord, useRegex, revisionTick, revision, rootRef]);

  // Paint. `revisionTick` is also here: the Ranges in the ref are new objects.
  useEffect(() => {
    if (!isOpen) {
      clearHighlights();
      return;
    }
    const index = useUIStore.getState().search.currentIndex;
    paintHighlights(rangesRef.current, index);
  }, [isOpen, currentIndex, revisionTick, revision, query, caseSensitive, wholeWord, useRegex]);

  // Bring the current match into view inside the viewer's scroller.
  useEffect(() => {
    if (!isOpen) return;
    const range = rangesRef.current[currentIndex];
    const element = range?.startContainer.parentElement;
    element?.scrollIntoView?.({ block: "center", inline: "nearest" });
  }, [isOpen, currentIndex, revisionTick, revision, query]);

  // Leaving the remote surface must not leave the shared slice open: the
  // local FindBar reads the same state and would open, pre-filled with a query
  // typed against another machine's document, the next time a local tab shows.
  useEffect(() => {
    return () => {
      clearHighlights();
      useUIStore.getState().searchClose();
    };
  }, []);
}
