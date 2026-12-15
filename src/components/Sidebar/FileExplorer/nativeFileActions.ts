/**
 * nativeFileActions — the two file-tree actions that belong to macOS itself.
 *
 * Purpose: 拷贝 and 分享 are the system's, not XMark's. Copy puts the FILE on the
 * pasteboard (so Paste in WeChat, Mail or Finder inserts the document, not a
 * path string), and Share hands the path to the OS share sheet. Both are native
 * commands (`src-tauri/src/macos_share.rs`), which is why they are not methods
 * of `useExplorerOperations`: that hook owns filesystem CRUD, and this owns the
 * platform bridge.
 *
 * Key decisions:
 *   - **Copy is not Duplicate.** The in-place copy stays where it was; this adds
 *     Finder's meaning of the same word, which is what a user expects when they
 *     copy a file and switch to another app.
 *   - **Success is announced, failure is shown.** A clipboard change is
 *     invisible, so Copy toasts the file's name; a refused copy must not leave a
 *     menu item that silently did nothing.
 *   - **Share announces nothing on success** — the sheet IS the feedback — but a
 *     refusal (unsupported platform, vanished file) is surfaced.
 *
 * @coordinates-with services/macos/systemShare.ts — the invoke bridge
 * @coordinates-with ContextMenu.tsx — the items that emit these actions
 * @coordinates-with useExplorerActionWiring.ts — the consumer
 * @module components/Sidebar/FileExplorer/nativeFileActions
 */
import { basename } from "@tauri-apps/api/path";
import {
  copyFilePathToClipboard,
  sharePath,
  type ShareAnchor,
} from "@/services/macos/systemShare";
import { imeToast as toast } from "@/services/ime/imeToast";
import { showError, FileErrors } from "@/services/dialogs/errorDialog";
import { fileExplorerError } from "@/utils/debug";
import { errorMessage } from "@/utils/errorMessage";
import i18n from "@/i18n";

/** Put the file itself on the system clipboard (Finder's 拷贝). */
export async function copyFileToClipboard(path: string): Promise<void> {
  try {
    await copyFilePathToClipboard(path);
    toast.success(i18n.t("dialog:toast.fileCopied", { name: await basename(path) }));
  } catch (error) {
    fileExplorerError(" Failed to copy file to clipboard:", error);
    await showError(FileErrors.copyFailed);
  }
}

/**
 * Open the OS share sheet for the path. `anchor` is where the click that
 * opened the menu landed, so the sheet pops from the menu item rather than from
 * the window's top-right corner.
 */
export async function shareFile(path: string, anchor?: ShareAnchor): Promise<void> {
  try {
    await sharePath(path, anchor);
  } catch (error) {
    fileExplorerError(" Failed to share:", error);
    await showError(errorMessage(error));
  }
}
