/**
 * Split-pane chrome must not overlap the panes, measured in a real engine.
 *
 * The type-size / view-mode row used to be `position: absolute` over the
 * panes' top-right corner, so it lay across whatever each pane drew there: the
 * HTML trust bar, the read-only banner, source text. It now lives in the
 * window's chrome strip (portalled there by EditorToolbarSlot); this test
 * renders the PRODUCTION layout — SplitPaneFrame, the component SplitPaneEditor
 * renders through — with the real ViewModeToggle and their real stylesheets,
 * and measures the row the frame is handed for the no-chrome-strip case:
 * its own band above the body, never over it.
 *
 * The read-only pill is the one control still allowed to float; what must hold
 * is that it takes no layout height and, while it is hidden, cannot eat a tap
 * meant for the content beneath it.
 */
import { describe, it, expect, afterEach } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { flushSync } from "react-dom";
import "@/styles/index.css";
import "@/styles/button-shared.css";
import "@/lib/formats/adapters/html-preview.css";
import { SplitPaneFrame } from "./SplitPaneFrame";
import { ViewModeToggle } from "./ViewModeToggle";
import { HtmlTrustBar } from "@/lib/formats/adapters/HtmlTrustBar";
import "@/components/Editor/EditorToolbar/editor-toolbar.css";
import type { SplitViewMode } from "@/lib/formats/types";

type Box = Pick<DOMRect, "top" | "right" | "bottom" | "left" | "height">;
const intersects = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
const noop = () => {};

let root: Root | null = null;
let host: HTMLElement | null = null;

function mount(mode: SplitViewMode, readOnlyActions: boolean): HTMLElement {
  host = document.createElement("div");
  // Fit the viewport: elementFromPoint returns null for points outside it.
  host.style.cssText = `width: ${Math.min(1000, window.innerWidth - 16)}px; height: 600px; display: flex`;
  document.body.append(host);
  root = createRoot(host);
  const trustBar = (
    <div className="html-preview">
      <HtmlTrustBar documentKey="/doc.html" trusted stale={false} canTrust error={null} onEnable={noop} onRevoke={noop} onReload={noop} />
    </div>
  );
  flushSync(() =>
    root!.render(
      <SplitPaneFrame
        ariaLabel="Editor"
        formatId="html"
        sourceFraction={mode === "split" ? 0.5 : mode === "source" ? 1 : 0}
        toolbar={
          <div className="editor-toolbar editor-toolbar--inline">
            <ViewModeToggle mode={mode} onChange={noop} />
          </div>
        }
        leftControls={
          readOnlyActions ? (
            <div className="editor-readonly-actions">
              <button type="button" className="editor-readonly-actions__btn">
                Enable editing
              </button>
            </div>
          ) : undefined
        }
        source={mode === "preview" ? undefined : <pre className="probe-source">{"<!doctype html>\n<p>x</p>"}</pre>}
        resizeHandle={mode === "split" ? <div className="split-pane-editor__resize-handle" /> : undefined}
        preview={mode === "source" ? undefined : trustBar}
      />,
    ),
  );
  return host;
}

afterEach(() => {
  root?.unmount();
  host?.remove();
  root = null;
  host = null;
  document.documentElement.classList.remove("dark-theme");
});

const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;
const box = (sel: string) => q(sel)!.getBoundingClientRect();

const CASES = (["split", "source", "preview"] as const).flatMap((mode) =>
  [false, true].flatMap((actions) => [false, true].map((dark) => ({ mode, actions, dark }))),
);

describe("split-pane chrome layout (real engine, production frame)", () => {
  it.each(CASES)("mode $mode, read-only actions $actions, dark $dark: one row above the body", ({ mode, actions, dark }) => {
    if (dark) document.documentElement.classList.add("dark-theme");
    const host = mount(mode, actions);
    const toolbar = box(".editor-toolbar");
    const body = box(".split-pane-editor__body");
    const pane = host.getBoundingClientRect();

    // The control row is a band of its own: the panes start BELOW it, so
    // nothing of the chrome can ever sit over the first line of the document.
    expect(toolbar.top - pane.top).toBeLessThanOrEqual(1);
    expect(toolbar.bottom).toBeLessThanOrEqual(body.top + 1);
    expect(body.top - toolbar.bottom).toBeLessThanOrEqual(1);
    expect(body.height).toBeGreaterThan(400);

    if (actions) {
      // The read-only pill floats over the panes (zero layout height), stays in
      // the top strip, and never overlaps the control row.
      const pill = box(".editor-readonly-actions");
      const overlay = box(".editor-overlay");
      expect(intersects(pill, body)).toBe(true);
      expect(overlay.top - body.top).toBeLessThanOrEqual(8);
      expect(intersects(pill, toolbar)).toBe(false);
      // Hidden at rest: a tap on that spot belongs to the content beneath it.
      const centre = { x: pill.left + pill.width / 2, y: pill.top + pill.height / 2 };
      const under = document.elementFromPoint(centre.x, centre.y);
      expect(under !== null && q(".editor-readonly-actions")!.contains(under)).toBe(false);
    }
  });

  it("both ends of the trust bar hit-test to the trust bar", () => {
    mount("split", false);
    const bar = box(".html-preview__trust");
    const mid = bar.top + bar.height / 2;
    for (const x of [bar.left + 4, bar.right - 4]) {
      const hit = document.elementFromPoint(x, mid);
      expect(hit !== null && q(".html-preview__trust")!.contains(hit)).toBe(true);
    }
  });
});
