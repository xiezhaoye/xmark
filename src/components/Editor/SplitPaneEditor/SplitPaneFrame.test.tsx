/**
 * SplitPaneFrame — the split-pane layout's structure.
 *
 * The order and presence of the rows is the contract the real-engine geometry
 * test (splitPaneLayout.webkit.test.tsx) measures: the control row (given by
 * the surface, portalled to the title bar on macOS), then the body
 * (source | resize | preview), with the read-only actions as a floating pill.
 * These pin that structure in jsdom so a reorder fails here before it fails in
 * WebKit.
 */
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { SplitPaneFrame } from "./SplitPaneFrame";

function frame(props: Partial<Parameters<typeof SplitPaneFrame>[0]> = {}) {
  const { container } = render(
    <SplitPaneFrame ariaLabel="Editor" formatId="html" sourceFraction={0.5} {...props} />,
  );
  return container.querySelector(".split-pane-editor") as HTMLElement;
}

const classesOf = (el: Element) => [...el.children].map((c) => c.className);

describe("SplitPaneFrame", () => {
  it("puts the control row in flow, above the body", () => {
    const root = frame({
      toolbar: <span className="probe-toolbar">controls</span>,
      source: <span>src</span>,
      resizeHandle: <div className="split-pane-editor__resize-handle" />,
      preview: <span>preview</span>,
    });
    expect(classesOf(root)).toEqual(["probe-toolbar", "split-pane-editor__body"]);
    const body = root.querySelector(".split-pane-editor__body") as HTMLElement;
    expect(classesOf(body)).toEqual([
      "split-pane-editor__source",
      "split-pane-editor__resize-handle",
      "split-pane-editor__preview",
    ]);
  });

  it("floats only the read-only actions over the body", () => {
    const root = frame({
      leftControls: <button type="button">enable</button>,
      source: <span>src</span>,
      preview: <span>preview</span>,
    });
    // One overlay, one slot: the controls that used to sit in its centre and
    // right slots now live in the title bar.
    expect(classesOf(root)).toEqual(["editor-overlay", "split-pane-editor__body"]);
    const overlay = root.querySelector(".editor-overlay") as HTMLElement;
    expect(classesOf(overlay)).toEqual(["editor-overlay__left"]);
    expect(overlay.textContent).toBe("enable");
  });

  it("renders no overlay when there are no read-only actions", () => {
    const root = frame({ source: <span>src</span> });
    expect(root.querySelector(".editor-overlay")).toBeNull();
  });

  it("omits an empty pane slot, so single-pane modes keep one pane", () => {
    const root = frame({ toolbar: <span>t</span>, preview: <span>p</span> });
    expect(root.querySelector(".split-pane-editor__source")).toBeNull();
    expect(root.querySelector(".split-pane-editor__preview")).not.toBeNull();
  });

  it("carries the label, the format id and the source share", () => {
    const root = frame({ sourceFraction: 0.3, formatId: "json" });
    expect(root.getAttribute("role")).toBe("group");
    expect(root.getAttribute("aria-label")).toBe("Editor");
    expect(root.dataset.formatId).toBe("json");
    expect(root.style.getPropertyValue("--split-pane-source-fraction")).toBe("0.3");
  });
});
