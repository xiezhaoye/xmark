# Changelog

All notable changes to VMark are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and VMark uses
[Semantic Versioning](https://semver.org/).

Each release's section is its release notes: the release workflow publishes it
as the GitHub release body and as the "what's new" text of the in-app update
card, and refuses to release a version that has no section here. Write the
section as part of the version bump (`.claude/rules/40-version-bump.md`).

## [Unreleased]

## [0.1.8] - 2026-12-15

### Changed

- The share action now lives only in the file context menu; the share button at
  the right of the preview toolbar is gone.

### Fixed

- Right-clicking an open folder in the workspace rail and choosing Close closed
  the workspace but left its group bookmark behind, so the row stayed in the
  list. Close now also removes the bookmark from the group it was clicked in;
  cancelling a dirty prompt keeps it.

## [0.1.7] - 2026-12-15

### Added

- The preview toolbar — zoom out, the current percentage as a reset, zoom in,
  source, split and preview — now lives in the window's title bar instead of
  floating over the first line of the document, and stays visible while you
  write. Windows and layouts without a title bar keep the row inline.
- Explorer right-click "Copy" puts the file itself on the macOS clipboard, ready
  to paste into WeChat, Mail or Finder; "Share…" opens the macOS share sheet
  anchored at the menu. "Duplicate" is renamed 创建副本 to keep the two apart.
- A paired remote server's documents can be edited in place, the remote viewer
  has in-document find, and the explorer offers a Finder-style list view for
  local and remote folders.

### Changed

- Large workspaces use much less memory. Refreshing the file tree reuses
  unchanged trees and sorted branches, path listing hydrates paths in place,
  quick open defers the workspace scan until a query needs it, bounds the
  ranked candidates and computes highlights only for the rows on screen. In a
  synthetic 50k-node benchmark the module peaks drop from 286 MB to 86 MB on
  repeated tree refreshes and from 290 MB to 145 MB on repeated fuzzy searches.

### Fixed

- A remote document no longer stays on "loading" after being clicked, and
  switching a window to a paired server no longer spins forever on its groups.
- Remote images are fetched from the asset route instead of being read as text.

## [0.1.6] - 2026-11-04

### Added

- A zoom control at the top centre of every preview — markdown, HTML, and the
  split-pane viewers — with smaller/larger buttons, the current percentage as a
  reset to 100%, and ← / → on the keyboard. The value is remembered across
  documents and windows.
- ⌘+ / ⌘− / ⌘0 zoom the whole window through the platform's own page zoom, the
  same mechanism the browser uses, so it needs no reflow and answers instantly.
- Settings → Formats has a "offer trusted HTML preview" switch. Turned off, an
  HTML preview is always the sandboxed frame and the trust control never
  appears. A document trusted earlier in the session stops executing at once.

### Fixed

- Switching a window to a paired remote server never loaded its groups: `open()`
  seeded the status with `loading`, while the loader only runs on `idle`, so
  every column spun forever.
- A remote document stayed on "loading" after being clicked. The reader wrote
  the status back to `loading` on the way in, which unmounted the view that had
  asked for the read, whose remount asked again — a read loop that never painted.
  Markdown links inside a document were caught by the same loop.
- Remote previews now dispatch on what the server can actually serve: an image
  is fetched from the asset route instead of being read as text (every image
  previously failed with a 415 behind an error card), every image type the
  server supports is recognised, and a kind with no route (PDF, DOCX, ZIP) says
  so instead of spending a request.
- An HTML preview showed only its first few lines. The frame's height resolved
  against an auto-height ancestor and collapsed to the browser's 150px default.
- The status-bar "opening large file" indicator stayed for the rest of the
  session after a large non-markdown file (an HTML page, a PDF), because only
  the markdown editor ever cleared it.
- An empty placeholder instance no longer reads as a phantom
  "Ungrouped → Untitled" row in the workspace rail; it earns its row only once
  it holds a tab.
- Zooming an HTML preview now also works on this WebKit build, where a
  subframe's rendering does not follow a CSS `zoom` on its ancestor: the frame is
  scaled by a compositor transform with its layout box divided first, so the
  document still reflows at the narrower width.

### Removed

- The "HTML preview is sandboxed, its security review is in progress" notice
  above every HTML preview. The sandbox is already the frame's own attribute.

## [0.1.5] - 2026-10-19

### Added

- Settings → Servers lists the Macs you have paired with, and each row now
  carries a refresh button: a server that was unreachable when the page opened
  can be checked again without leaving the page.
- "This Mac" is now a row like any other — same height, its own Tailscale
  address underneath, and a status dot — instead of a header above the list.

### Changed

- A server's reachability is a coloured dot after its name (green online, grey
  unreachable, orange token rejected) rather than a word beside the row. The
  meaning is still announced to a screen reader.
- The selected row is highlighted across its whole width, in a lighter tint,
  with a rounded corner. "Current" is no longer printed on the row; the filled
  radio and the fill say it, and the word remains available to screen readers.
- The radio beside each row is drawn like the one in Integrations: an outlined
  circle that fills when chosen.

### Fixed

- The "Switched" notice was read from the English bundle even in a Chinese
  interface. It now goes through the app's own translations.

## [0.1.4] - 2026-10-17

### Added

- XMark now keeps a copy of your workspace groups in
  `~/Library/Application Support/app.xmark/mobile-share.json`, updated
  whenever a group changes. It is what the new XMark Mobile reader serves:
  the companion `xmark-mobile-server` (in `server/mobile`) lets an iPhone on
  your Tailscale network browse the folders in your groups, read-only, and
  never sees folders that are not in a group.
## [0.1.3] - 2026-10-16

### Added

- Drag a group's name in the workspace rail to reorder the groups, and drag
  a folder to reorder it within its group. A line shows where it will land;
  Esc cancels the drag. Alt+Up/Down moves the focused group or folder one
  slot from the keyboard.
- Drag a folder onto another group to move it there: into the gap you point
  at, or to the end when that group is collapsed or empty (its header is
  highlighted). If the group already holds the folder, it only leaves the
  group it came from.

### Fixed

- A single trackpad tap on the workspace rail or the file tree now selects
  the row, even when the window was not active. Before, the first tap only
  activated the window and had to be repeated.

## [0.1.2] - 2026-10-13

### Added

- Settings > Integrations can install XMark's MCP server into Pi
  (`~/.pi/agent/mcp.json`) and DeepSeek Harness. For DeepSeek Harness it
  writes a marked block into the home-level patch file
  `~/.dsh/cordis.patch.yml`, which applies to every profile, and never
  touches the rest of that file.

### Changed

- Terminals you are not looking at, including those of other workspaces,
  release their GPU renderer and take it back when shown again. Their
  output and running commands are unaffected.
- One window holds at most 12 terminals across all its workspaces. At the
  limit the + button explains why it is disabled; no terminal is ever
  closed for you.

## [0.1.1] - 2026-10-13

### Fixed

- MCP `open_workspace` one-shot approvals are bound to the authenticated
  bridge connection, so another client cannot consume them.

### Changed

- New app icon: an M built from two columns and a chevron, echoing XMark's
  three-column layout. It replaces VMark's icon in the Dock, Finder and the
  About page, with the Liquid Glass look on macOS 26.
- Downloads and in-app updates are served from xmark.xiezhaoye.site, so they
  work without reaching GitHub.

## [0.1.0] - 2026-10-13

First XMark release: an unofficial fork of VMark 0.9.99 by Xiaolai Li.

### Added (XMark fork)

- Three-column layout: the workspace column lists workspaces by their full
  folder name and is resizable.
- Workspace groups: named, collapsible, persisted groups of folders, filled
  from a workspace's context menu or a group's "+"; a folder may belong to
  several groups; ungrouped open workspaces are listed separately.
- Both side columns fold into a thin strip that expands on click.
- Settings > Appearance > Sidebar text size (13-16 px).

### Changed (XMark fork)

- Clicking a folder row in the file tree opens or closes it; file-tree and
  workspace rows are no longer draggable, so trackpad clicks register.
- The workspace column's hover "Duplicate" badge moved into the context menu.
- File-tree toolbar rearranged; "show all files" is an eye toggle with a
  state-aware tooltip; the status bar no longer has an "open sidebar" button.
- Renamed to XMark with its own app identifier (`app.xmark`), keychain
  entries, `xmark` command-line launcher and update channel, so it installs
  alongside VMark without sharing settings or updates. Its AI (MCP) entry is
  `xmark`, separate from VMark's `vmark`.
- The workspace column is on by default.

## Upstream VMark history

## [0.9.99] - 2026-10-13

### Changed

- Updated Tauri to 2.12.2, the editor engine (Tiptap 3.31.4 and its
  ProseMirror packages), Mermaid 12.1, KaTeX 0.19 and the diagram renderer
  (Graphviz 16.1), along with other routine dependency updates. The trusted
  HTML preview's isolation was re-checked against the new Tauri release: a
  previewed document still cannot reach VMark.

### Security

- Updated `quinn-proto` past five newly published advisories
  (RUSTSEC-2026-0338 to 0342). It was listed among VMark's dependencies but
  not built into the app, so no released version was exposed.

## [0.9.98] - 2026-10-12

### Added

- Terminal: scroll up to read earlier output and keep typing. While the
  prompt is out of view, a floating copy of the rows you are typing into —
  the shell prompt, or the input box of a tool such as Claude Code — appears
  at the bottom of the terminal, and typing no longer snaps the view back
  down. Keys still go to the shell, so tab completion, history and input
  methods work as before. Pressing Enter or Ctrl+C, or clicking the arrow on
  the floating row, jumps back to the prompt. Thanks to @ijerrywong for the
  idea and the implementation (#1545).

### Security

- Genie, workflow and GitHub Action YAML files are now read by a parser
  written in safe Rust. The previous one was built on an unmaintained
  machine translation of C code (RUSTSEC-2024-0449). Files that parsed before
  parse the same way: only `true` and `false` count as booleans, and a
  duplicate key is still an error.

## [0.9.97] - 2026-10-10

### Fixed

- In rich-text mode, a few unlisted shortcuts inherited from the editor
  library (Cmd+Option+0 to 6, Cmd+Shift+7 and Cmd+Shift+8; Ctrl on Windows and
  Linux) no longer reformat text behind VMark's back. Pressed inside a code
  block they could turn the whole block into a heading or a list and lose its
  fence. VMark's own heading and list shortcuts are unchanged.

## [0.9.96] - 2026-10-09

### Fixed

- On Windows, launching VMark while an earlier VMark is stuck in the
  background no longer starts a broken second copy that shows an empty
  window. VMark now explains that the earlier process is not responding and
  asks you to end it in Task Manager before starting again
  ([#1527](https://github.com/xiaolai/vmark/issues/1527)).
- On Windows and Linux, VMark no longer retries a browser setting every few
  seconds in the background, which filled the log with
  "embedded browser surface is macOS-only" warnings.

## [0.9.95] - 2026-10-09

### Fixed

- The first press of Cmd+Q is now clearly acknowledged. VMark asks for a
  second press to quit, but the "press again" hint could go unseen when no
  window had focus (for example after choosing Quit from the menu) or when
  the status bar was hidden, so quitting looked broken
  ([#1528](https://github.com/xiaolai/vmark/issues/1528)).
- The welcome screen no longer cuts off its title and buttons when a long
  list of recent files and workspaces is taller than the window; you can
  scroll back to the top.
- On Windows and Linux, if opening a second VMark window fails during a
  relaunch and no window is left, VMark now exits instead of staying alive as
  an invisible process that blocks every later launch. This is a partial fix
  for [#1527](https://github.com/xiaolai/vmark/issues/1527); the underlying
  cause of the reported crash is still being investigated.

### Security

- Updated the MCP SDK used by the AI tool server to 1.31.0, which fixes a
  high-severity flaw (GHSA-6qxp-vccf-f47h) where its OAuth client could send
  saved credentials to a server it should not trust.

## [0.9.94] - 2026-10-07

### Changed

- Updated the app framework, Tauri, to 2.12. The protection that keeps a
  trusted HTML preview from calling into VMark was checked again on the new
  version.

### Fixed

- Mermaid diagrams in documents no longer go blank when you stop editing
  them on older macOS versions. A style meant for standalone `.mmd` files was
  leaking into documents and shrinking diagrams to nothing
  ([#1215](https://github.com/xiaolai/vmark/issues/1215)).

### Security

- The framework update drops the unmaintained `unic-*` Rust crates, clearing
  five advisories (RUSTSEC-2025-0075, -0080, -0081, -0098 and -0100).

## [0.9.93] - 2026-10-06

### Changed

- Linux: the terminal follows the usual Linux terminal convention. Plain
  Ctrl+letter goes to the shell, so readline and editors such as nano and vim
  get Ctrl+A, Ctrl+K, Ctrl+F and the rest. Ctrl+C copies a selection and
  otherwise interrupts, and Ctrl+V pastes. Terminal actions use Ctrl+Shift
  (C, V, A, K, F), plus Ctrl+Insert and Shift+Insert
  ([#1508](https://github.com/xiaolai/vmark/issues/1508)).
- Command-line tools in the terminal now print clickable links where they
  support them.

### Fixed

- The ↓ button in a footnote preview jumps to the footnote text again
  ([#1506](https://github.com/xiaolai/vmark/issues/1506)).
- Fast typing in the terminal no longer reaches the shell out of order
  ([#1507](https://github.com/xiaolai/vmark/issues/1507)).
- Linux: typed characters in the terminal appear right away instead of one
  keystroke late. The terminal now always uses its DOM renderer there, and the
  WebGL option is hidden ([#1511](https://github.com/xiaolai/vmark/issues/1511)).
- Ctrl+K (Cmd+K on macOS) in the terminal clears it without also reaching the
  editor's Insert Link shortcut.

### Security

- Updated `source-map-js`, a build-time dependency, for GHSA-68fv-2mgg-jv7q.

## [0.9.92] - 2026-10-04

### Added

- Settings → About has a **Third-party notices** link that opens the license
  notices of the open-source software bundled with VMark.
- The update card shows the new version's release notes instead of a link to
  them.
- **Close All** now also closes pinned tabs, after asking you to confirm.

### Changed

- With no AI provider set up, AI features say so instead of quietly trying
  Ollama.
- **Save All and Quit** saves the documents in every window, then quits.
- Closing a workspace also closes its pinned tabs.
- The version-history retention setting can no longer go below one day.
- Faster: typing, Enter, paste and cut with hundreds of cursors; startup; the
  split preview of a large document, which now waits for typing to pause;
  auto-save of an unchanged document; and the word count.

### Fixed

- Footnote previews open at the right height when you move straight from one
  footnote to another, in both modes
  ([#1494](https://github.com/xiaolai/vmark/issues/1494)).
- Windows and Linux: a large document no longer jumps in height a moment after
  you stop typing or after it loads.
- **Close All** closes every unpinned tab; it used to close nothing.
- A file that starts with a byte-order mark keeps it when saved.
- Markdown is written back the way it was read in more cases: hard line
  breaks, loose lists, code-fence info, image alt text, `<details>` summaries,
  inline HTML, and a horizontal rule at the start of a document.
- Renumbering footnotes no longer damages text next to their definitions.
- Find and Replace continues after the inserted text, and the Source-mode
  match counter follows the current match.
- CJK formatting no longer pairs a bracket or quote across paragraphs, and
  currency and unit spacing no longer joins lines.
- Input methods: a composition in progress is no longer disturbed by an
  external file change or an AI write, and the Enter that confirms a
  composition no longer triggers a Source-mode popup.
- Copying in Source mode copies the Markdown exactly as written.
- The AI status bar's **Retry** runs the failed request again, and **Cancel**
  stops the provider.
- Windows: AI command-line tools installed as `.cmd` launchers start correctly.
- Embedded YouTube, Vimeo and Bilibili videos play in the released app.
- The math editor keeps your edit when you click outside it, and math
  rendering recovers after a failed load.
- PDF export: margin fields can be cleared while editing, exports to a drive
  root work, and a failed export no longer leaves a window behind.
- Version history restores a version through the normal save, so the file on
  disk matches.
- Moving a file with **Move To** removes the original.
- A skipped update is no longer announced again.
- Terminal: a shell that exits is noticed, and a stuck shell can be stopped.
- Workflows: a step's condition decides whether it runs, cancelling stops the
  run cleanly, and Alt+Arrow follows the current job.
- Context menus stay on screen, and a tab drag ends when the window loses
  focus.
- More of the interface is translated, including save dialogs, file errors and
  the file-manager name; Korean sentences end with a period.

### Security

- Links and forms inside rendered previews and diagrams can no longer navigate
  the app, an SVG's styles stay inside that SVG, and app windows refuse to
  navigate away from VMark's own pages.
- Pasted HTML is read without loading any images or running anything in it.
- The terminal and AI features run only shells and editors VMark found on your
  system, with checked arguments.
- MCP: each request acts for the window that sent it, file access follows the
  tabs that are actually open, and the local preview server no longer puts its
  session token in page addresses.
- Text from web pages and the system is escaped before it is written to logs.
- Dependencies with published security fixes were updated.

## [0.9.91] - 2026-10-01

### Fixed

- Source mode: editing a footnote definition no longer loses the editor's
  focus, and footnote previews stay out of the way while text is selected
  ([#1491](https://github.com/xiaolai/vmark/issues/1491)).

## [0.9.90] - 2026-10-01

### Added

- Terminal: Claude Code and Codex replies that contain a Markdown table or a
  Mermaid diagram can be rendered beside the terminal. Turn it on with
  Settings → Terminal → Automatic transcript rendering (off by default).

### Fixed

- Moving the terminal panel between top and bottom, or left and right, no
  longer restarts every running shell.

## [0.9.89] - 2026-09-30

### Fixed

- macOS: programs run in the integrated terminal can ask for the microphone,
  the camera and Apple Events. Recording tools such as FFmpeg previously got
  silence with no permission prompt
  ([#1483](https://github.com/xiaolai/vmark/issues/1483)).

## [0.9.88] - 2026-09-30

### Changed

- Documents with many formulas open and scroll faster: inline math renders as
  it nears the viewport, KaTeX fonts load while the editor is still empty, and
  images decode off the main thread.
- Find and replace, and list handling in long documents, take time linear in
  the document's size.

### Fixed

- The editor keeps block sizes steady while idle, so the view no longer jumps
  ([#1472](https://github.com/xiaolai/vmark/issues/1472)).
- Switching back to a tab restores the reading position by block, and the view
  holds still when formulas finish rendering above it.
- An edited formula re-renders at once, without flashing its source.
- Printing exports the document's Markdown even when the live editor went away
  during the export.
- Terminal: every new shell starts on a reset terminal, clipboard writes from
  programs (OSC 52) are bounded, and "press any key" after a program exits
  waits until its last lines are shown.

### Security

- Raised the `markdown-it` version floor past GHSA-253c-mchw-3w2r.

[Unreleased]: https://github.com/xiezhaoye/xmark/compare/v0.1.8...HEAD
[0.1.8]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.8
[0.1.7]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.7
[0.1.6]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.6
[0.1.5]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.5
[0.1.4]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.4
[0.1.3]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.3
[0.1.2]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.2
[0.1.1]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.1
[0.1.0]: https://github.com/xiezhaoye/xmark/releases/tag/v0.1.0
[0.9.99]: https://github.com/xiaolai/vmark/releases/tag/v0.9.99
[0.9.98]: https://github.com/xiaolai/vmark/releases/tag/v0.9.98
[0.9.97]: https://github.com/xiaolai/vmark/releases/tag/v0.9.97
[0.9.96]: https://github.com/xiaolai/vmark/releases/tag/v0.9.96
[0.9.95]: https://github.com/xiaolai/vmark/releases/tag/v0.9.95
[0.9.94]: https://github.com/xiaolai/vmark/releases/tag/v0.9.94
[0.9.93]: https://github.com/xiaolai/vmark/releases/tag/v0.9.93
[0.9.92]: https://github.com/xiaolai/vmark/releases/tag/v0.9.92
[0.9.91]: https://github.com/xiaolai/vmark/releases/tag/v0.9.91
[0.9.90]: https://github.com/xiaolai/vmark/releases/tag/v0.9.90
[0.9.89]: https://github.com/xiaolai/vmark/releases/tag/v0.9.89
[0.9.88]: https://github.com/xiaolai/vmark/releases/tag/v0.9.88
