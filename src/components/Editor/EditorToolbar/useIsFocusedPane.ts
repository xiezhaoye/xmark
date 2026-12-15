/**
 * useIsFocusedPane — "does this subtree belong to the pane the window acts on".
 *
 * The editor control row is ONE row per window, but a split window mounts two
 * editor surfaces, each rendering its own copy of it. Portalling both would
 * stack two zoom controls and two view-mode toggles in the same 40px strip;
 * loading the second over the first would silently swap their meanings. Only
 * the focused pane contributes, which is also the pane the toolbar's actions
 * already target everywhere else (#1081).
 *
 * Outside a pane (no split, no PaneProvider) the answer is trivially yes.
 *
 * @coordinates-with contexts/PaneContext.tsx — the pane a subtree renders in
 * @coordinates-with stores/paneStore.ts — which pane is focused
 * @coordinates-with EditorToolbarSlot.tsx — the only consumer
 * @module components/Editor/EditorToolbar/useIsFocusedPane
 */
import { usePaneContext } from "@/contexts/PaneContext";
import { useWindowLabel } from "@/contexts/WindowContext";
import { usePaneStore } from "@/stores/paneStore";

export function useIsFocusedPane(): boolean {
  const pane = usePaneContext();
  const windowLabel = useWindowLabel();
  const split = usePaneStore((state) => state.byWindow[windowLabel] ?? null);

  if (!pane) return true;
  if (!split?.enabled) return true;
  return split.focusedPane === pane.paneId;
}
