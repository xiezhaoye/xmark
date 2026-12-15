/**
 * systemShare — the macOS share sheet and "copy this file" pasteboard bridges.
 *
 * Purpose: two things the webview cannot do by itself.
 *
 *   1. **Put a FILE on the clipboard.** `navigator.clipboard` and the Tauri
 *      clipboard plugin only carry text, so 复制/拷贝 in the file tree had to
 *      either duplicate the file in place or write its path — neither of which
 *      pastes a file into WeChat, Mail or Finder. The native side writes an
 *      `NSURL` on `NSPasteboard`, which is what every app's Paste reads.
 *   2. **Open the system share sheet** with the current document, so the user
 *      picks the app instead of XMark guessing a format.
 *
 * Key decisions:
 *   - **File first, text as the fallback.** `shareDocument` sends the path when
 *     one exists and the caller says the buffer is clean; otherwise it sends the
 *     text, because a share sheet that hands over a stale on-disk copy of what
 *     the user is looking at is worse than no file at all.
 *   - **The anchor is the click point**, passed straight through so the sheet
 *     pops from the button or menu item that opened it rather than from the
 *     middle of the window. The native side clamps it to the view.
 *   - **The Rust side decides the capability**, not this module: on Windows and
 *     Linux these commands answer `unsupported`, and the UI does not offer them.
 *
 * @coordinates-with src-tauri/src/macos_share.rs — the AppKit implementation
 * @coordinates-with components/Editor/EditorToolbar/nativeFileActions.ts — toolbar caller
 * @coordinates-with components/Sidebar/FileExplorer/useExplorerOperations.ts — menu caller
 * @module services/macos/systemShare
 */
import { invoke } from "@tauri-apps/api/core";

/** Where the click that opened the sheet happened, in CSS pixels. */
export interface ShareAnchor {
  x: number;
  y: number;
}

export interface ShareDocumentInput {
  /** Absolute path of the file to share, or null to share `text`. */
  path: string | null;
  /** Document text; used only when `path` is null. */
  text: string | null;
}

/** Open the macOS share sheet for a document (file when clean, text otherwise). */
export async function shareDocument(
  input: ShareDocumentInput,
  anchor?: ShareAnchor,
): Promise<void> {
  await invoke("share_document", {
    path: input.path,
    text: input.path === null ? input.text : null,
    anchorX: anchor?.x ?? null,
    anchorY: anchor?.y ?? null,
  });
}

/** Open the macOS share sheet for a path on disk (file tree, tab menus). */
export async function sharePath(path: string, anchor?: ShareAnchor): Promise<void> {
  await shareDocument({ path, text: null }, anchor);
}

/**
 * Put the file at `path` on the system clipboard, so Paste in another app
 * inserts the file itself.
 */
export async function copyFilePathToClipboard(path: string): Promise<void> {
  await invoke("copy_file_to_clipboard", { path });
}
