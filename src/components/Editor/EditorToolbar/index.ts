/**
 * EditorToolbar — the editor's one control row, and where it is mounted.
 *
 * Exports the slot every document surface renders its controls through, plus
 * the share action that sits at its right end. The chrome slot itself
 * (`.title-bar-tools`) belongs to the title bar, which publishes it; see
 * components/TitleBar/editorToolbarHost.ts.
 *
 * @module components/Editor/EditorToolbar
 */
export { EditorToolbarSlot } from "./EditorToolbarSlot";
export { ShareButton } from "./ShareButton";
