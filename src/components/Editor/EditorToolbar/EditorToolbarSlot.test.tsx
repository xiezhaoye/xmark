/**
 * EditorToolbarSlot — where the editor's control row actually renders.
 *
 * Three behaviours, each one a bug if it regresses:
 *   1. with a chrome strip, the row is portalled INTO it and leaves no box in
 *      the surface (the reading area must keep its full height);
 *   2. without one (Windows/Linux), the same row renders in flow instead of
 *      disappearing — those platforms must keep their controls;
 *   3. in a split window, only the FOCUSED pane contributes a row, so the strip
 *      never holds two zoom controls fighting over one stored value.
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { act, render } from "@testing-library/react";
import { PaneProvider } from "@/contexts/PaneContext";
import { DEFAULT_SPLIT, usePaneStore } from "@/stores/paneStore";
import { setEditorToolbarHost } from "@/components/TitleBar/editorToolbarHost";
import { EditorToolbarSlot } from "./EditorToolbarSlot";

vi.mock("@/contexts/WindowContext", () => ({ useWindowLabel: () => "main" }));

function slot() {
  return (
    <EditorToolbarSlot>
      <span className="probe-control">100%</span>
    </EditorToolbarSlot>
  );
}

/** A detached chrome slot, appended so `:has`/layout selectors behave. */
function hostNode(): HTMLElement {
  const node = document.createElement("div");
  node.className = "title-bar-tools";
  document.body.append(node);
  return node;
}

afterEach(() => {
  setEditorToolbarHost(null);
  usePaneStore.setState({ byWindow: {} });
  document.body.innerHTML = "";
});

describe("EditorToolbarSlot", () => {
  it("portals the row into the chrome strip and renders nothing in the surface", () => {
    const host = hostNode();
    setEditorToolbarHost(host);
    const { container } = render(slot());

    expect(container.querySelector(".probe-control")).toBeNull();
    expect(host.querySelector(".editor-toolbar .probe-control")).not.toBeNull();
    // The in-flow fallback class belongs only to the no-chrome case.
    expect(host.querySelector(".editor-toolbar--inline")).toBeNull();
  });

  it("renders the row in flow when the window draws no chrome", () => {
    const { container } = render(slot());
    const inline = container.querySelector(".editor-toolbar--inline");
    expect(inline).not.toBeNull();
    expect(inline?.querySelector(".probe-control")).not.toBeNull();
  });

  it("follows the chrome slot when it appears after the surface mounted", () => {
    const { container } = render(slot());
    expect(container.querySelector(".editor-toolbar--inline")).not.toBeNull();

    const host = hostNode();
    act(() => setEditorToolbarHost(host));
    expect(host.querySelector(".probe-control")).not.toBeNull();
    expect(container.querySelector(".editor-toolbar")).toBeNull();
  });

  it("contributes nothing from the pane that is not focused", () => {
    const host = hostNode();
    setEditorToolbarHost(host);
    usePaneStore.setState({
      byWindow: { main: { ...DEFAULT_SPLIT, enabled: true, focusedPane: "primary" } },
    });

    const { container } = render(
      <PaneProvider value={{ paneId: "secondary", tabId: "tab-2" }}>{slot()}</PaneProvider>,
    );
    expect(container.querySelector(".probe-control")).toBeNull();
    expect(host.querySelector(".probe-control")).toBeNull();
  });

  it("contributes the focused pane's row", () => {
    const host = hostNode();
    setEditorToolbarHost(host);
    usePaneStore.setState({
      byWindow: { main: { ...DEFAULT_SPLIT, enabled: true, focusedPane: "secondary" } },
    });

    render(
      <PaneProvider value={{ paneId: "secondary", tabId: "tab-2" }}>{slot()}</PaneProvider>,
    );
    expect(host.querySelector(".probe-control")).not.toBeNull();
  });
});
