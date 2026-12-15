/**
 * ShareButton — the share action at the right of the editor's control row.
 *
 * Purpose: one click opens the macOS share sheet for the document on screen,
 * so the user chooses the app (WeChat, Mail, Notes, AirDrop …) instead of
 * XMark deciding how to export it.
 *
 * Key decisions:
 *   - **Clean file → share the file; otherwise share the text.** A saved file
 *     with unsaved edits must not be shared from disk (the recipient would get
 *     the previous version), and an untitled buffer has no file at all — both
 *     cases hand the buffer text to the sheet instead.
 *   - **The content is read at click time, not subscribed to.** Selecting the
 *     document content here would re-render the window chrome on every
 *     keystroke; a share is a discrete event that can read the store once.
 *   - **Failure is toasted, never silent.** The native side answers
 *     `unsupported` off macOS; a share that does nothing would read as a broken
 *     button.
 *
 * @coordinates-with services/macos/systemShare.ts — the native bridge
 * @coordinates-with EditorToolbarSlot.tsx — where this button is mounted
 * @module components/Editor/EditorToolbar/ShareButton
 */
import { useCallback, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { Share } from "lucide-react";
import { toast } from "sonner";
import {
  useActiveTabId,
  useDocumentFilePath,
  useDocumentIsDirty,
} from "@/hooks/useDocumentState";
import { useDocumentStore } from "@/stores/documentStore";
import { shareDocument } from "@/services/macos/systemShare";
import { errorMessage } from "@/utils/errorMessage";

export function ShareButton() {
  const { t } = useTranslation("editor");
  const tabId = useActiveTabId();
  const filePath = useDocumentFilePath();
  const isDirty = useDocumentIsDirty();

  const handleShare = useCallback(
    (event: MouseEvent<HTMLButtonElement>) => {
      const text = tabId
        ? (useDocumentStore.getState().documents[tabId]?.content ?? "")
        : "";
      const shareOnDisk = filePath !== null && !isDirty;
      void shareDocument(
        { path: shareOnDisk ? filePath : null, text },
        { x: event.clientX, y: event.clientY },
      ).catch((error: unknown) => {
        toast.error(errorMessage(error));
      });
    },
    [filePath, isDirty, tabId],
  );

  return (
    <button
      type="button"
      className="vm-btn vm-btn--compact editor-toolbar__share"
      onClick={handleShare}
    >
      <Share size={14} aria-hidden />
      {t("preview.share")}
    </button>
  );
}
