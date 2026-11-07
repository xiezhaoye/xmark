/**
 * The one remote document that ⌘S should write.
 *
 * Purpose: the Save command is window-global and was written for local tabs.
 * While a remote document is open for editing there is no local tab in front
 * of the user, so the menu item (and the keyboard chord) must reach the remote
 * draft instead of the hidden local document.
 *
 * At most one editor exists at a time (the remote column shows one document),
 * so a single slot is enough — and a `null` slot means "no remote draft", which
 * lets the command fall through to its normal local path.
 *
 * @coordinates-with components/RemoteBrowser/RemoteSourceEditor.tsx — registers
 * @coordinates-with services/commands/fileCommands.ts — consults before saving
 * @module services/remoteServers/activeSave
 */

type RemoteSaver = () => boolean;

let active: RemoteSaver | null = null;

/** Register the editor's save action, or clear it on unmount. */
export function registerActiveRemoteSave(saver: RemoteSaver | null): void {
  active = saver;
}

/**
 * True when a remote draft consumed the save. The saver answers synchronously
 * (it starts the async write and reports progress in its own bar) because the
 * command bus is synchronous; the write itself is not.
 */
export function saveActiveRemoteDocument(): boolean {
  return active ? active() : false;
}
