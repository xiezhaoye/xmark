/**
 * RemoteSourceEditor — write a remote document back to the machine that serves it.
 *
 * Purpose: the reader can now edit. The parent owns the draft (so a glance at
 * the preview does not discard it), the write goes through `saveDocument` (the
 * same authenticated, contained route as every read), and the parent's copy is
 * updated on success so the preview and a later mode switch show what was saved.
 *
 * Key decisions:
 *   - **A plain textarea, not the local editor.** The local CodeMirror surface
 *     is bound to a document tab (dirty state, autosave, hot-exit, history);
 *     handing it a remote file would put that file in all of them. The remote
 *     document is a server resource with one write path, so it gets one
 *     editable surface.
 *   - **Last write wins.** The pairing token authorizes writing; the user asked
 *     for overwrite semantics, so there is no mtime precondition to explain.
 *   - **⌘S reaches here.** The menu's Save command consults `activeSave` first,
 *     because the local tab behind the remote surface is not what the user is
 *     looking at. The chord is also handled on the textarea for the case where
 *     the menu does not consume it.
 *   - **Unsaved is visible, not modal.** A status line says 未保存 / 已保存 /
 *     保存失败; leaving the mode keeps the draft, switching documents does not.
 *
 * @coordinates-with services/remoteServers/browse.ts — saveDocument
 * @coordinates-with services/commands/fileCommands.ts — ⌘S routing
 * @module components/RemoteBrowser/RemoteSourceEditor
 */

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Save } from "lucide-react";
import { saveDocument } from "@/services/remoteServers/browse";
import { registerActiveRemoteSave } from "@/services/remoteServers/activeSave";
import { ICON_SM } from "@/utils/iconSizes";
import { remoteServerWarn } from "@/utils/debug";
import "./remote-editor.css";

type SaveState = "idle" | "saving" | "saved" | "error";

export interface RemoteSourceEditorProps {
  rootId: string;
  relPath: string;
  /** The document as loaded; also the base the dirty check compares against. */
  text: string;
  /**
   * The draft, owned by the parent so a mode switch (edit → preview → edit)
   * does not throw away what the user typed. `null` means "not editing yet".
   */
  value: string;
  onChange: (value: string) => void;
  /** The saved text, so the parent's preview and reload state see it. */
  onSaved: (text: string, info: { size: number; mtime: number }) => void;
  /** Markdown's rendered pane beside the draft; absent for source-only kinds. */
  renderPreview?: ((draft: string) => ReactNode) | undefined;
}

export function RemoteSourceEditor({
  rootId,
  relPath,
  text,
  value,
  onChange,
  onSaved,
  renderPreview,
}: RemoteSourceEditorProps) {
  const { t } = useTranslation("sidebar");
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const savingRef = useRef(false);
  // The menu handler runs outside React's render, so it reads the draft from
  // the field itself instead of a closure captured when the effect was set up.
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const save = useCallback(async () => {
    if (savingRef.current) return;
    const draft = inputRef.current?.value ?? value;
    if (draft === text) return;
    savingRef.current = true;
    setSaveState("saving");
    try {
      const info = await saveDocument(rootId, relPath, draft);
      setSaveState("saved");
      onSaved(draft, info);
    } catch (error) {
      // A failed write keeps the draft on screen; the status line is the
      // report, and the user can retry without retyping.
      remoteServerWarn("remote save failed:", error);
      setSaveState("error");
    } finally {
      savingRef.current = false;
    }
  }, [onSaved, relPath, rootId, text, value]);

  useEffect(() => {
    registerActiveRemoteSave(() => {
      void save();
      return true;
    });
    return () => registerActiveRemoteSave(null);
  }, [save]);

  const dirty = value !== text;
  const status =
    saveState === "saving"
      ? t("remote.saving")
      : saveState === "error"
        ? t("remote.saveFailed")
        : dirty
          ? t("remote.unsaved")
          : saveState === "saved"
            ? t("remote.saved")
            : "";

  return (
    <div className="remote-edit">
      <div className="remote-edit__bar">
        <span
          className={dirty ? "remote-edit__status remote-edit__status--dirty" : "remote-edit__status"}
          role="status"
          aria-live="polite"
        >
          {status}
        </span>
        <button
          type="button"
          className="vm-btn remote-edit__save"
          disabled={!dirty || saveState === "saving"}
          onClick={() => void save()}
          title={`${t("remote.save")} (⌘S)`}
        >
          <Save size={ICON_SM} aria-hidden />
          {t("remote.save")}
        </button>
      </div>
      <div className={renderPreview ? "remote-edit__body remote-edit__body--split" : "remote-edit__body"}>
        <div className="remote-edit__pane">
          <textarea
            ref={inputRef}
            className="remote-edit__input vm-scroll--thin"
            aria-label={t("remote.sourceMode")}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setSaveState("idle");
            }}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
                event.preventDefault();
                void save();
              }
            }}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            wrap="off"
          />
        </div>
        {renderPreview && <div className="remote-edit__preview vm-scroll--thin">{renderPreview(value)}</div>}
      </div>
    </div>
  );
}
