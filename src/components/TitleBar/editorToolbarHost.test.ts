/**
 * editorToolbarHost — the chrome slot registry.
 *
 * The contract the portal depends on: publishing a node notifies every
 * subscriber exactly once, re-publishing the same node is a no-op (the title
 * bar's ref callback runs on every commit), and unmounting clears the slot so a
 * later surface falls back instead of portalling into a detached element.
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { setEditorToolbarHost, useEditorToolbarHost } from "./editorToolbarHost";

afterEach(() => {
  setEditorToolbarHost(null);
});

describe("editorToolbarHost", () => {
  it("reports null before any chrome mounts, and the node once it does", () => {
    const { result } = renderHook(() => useEditorToolbarHost());
    expect(result.current).toBeNull();

    const node = document.createElement("div");
    act(() => setEditorToolbarHost(node));
    expect(result.current).toBe(node);
  });

  it("notifies once per real change — a re-publish of the same node is ignored", () => {
    const { result } = renderHook(() => useEditorToolbarHost());
    const node = document.createElement("div");
    act(() => setEditorToolbarHost(node));

    const subscriber = vi.fn();
    const other = renderHook(() => {
      subscriber();
      return useEditorToolbarHost();
    });
    subscriber.mockClear();

    act(() => setEditorToolbarHost(node));
    expect(subscriber).not.toHaveBeenCalled();

    const replacement = document.createElement("div");
    act(() => setEditorToolbarHost(replacement));
    expect(other.result.current).toBe(replacement);
    expect(result.current).toBe(replacement);
  });

  it("clears on unmount, so a later surface falls back instead of portalling into a detached node", () => {
    const node = document.createElement("div");
    const { result } = renderHook(() => useEditorToolbarHost());
    act(() => setEditorToolbarHost(node));
    act(() => setEditorToolbarHost(null));
    expect(result.current).toBeNull();
  });
});
