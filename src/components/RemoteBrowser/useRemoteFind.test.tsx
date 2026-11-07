/**
 * useRemoteFind — the remote half of the find contract.
 *
 * Behaviour under test: the count and current match land in the shared search
 * slice; a new query starts at its first match; navigation keeps the position
 * across re-scans; a document with no readable text reports zero; leaving the
 * surface closes the slice so the local FindBar cannot open over a stale query.
 *
 * @vitest-environment jsdom
 */
import { act, render, waitFor } from "@testing-library/react";
import { useRef } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { useUIStore } from "@/stores/uiStore";
import { useRemoteFind } from "./useRemoteFind";

function Harness({ html, hasDoc = true }: { html: string; hasDoc?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useRemoteFind(ref, html);
  return (
    <div ref={ref}>
      {hasDoc ? <div className="remote-doc" dangerouslySetInnerHTML={{ __html: html }} /> : <span />}
    </div>
  );
}

const search = () => useUIStore.getState().search;

beforeEach(() => {
  useUIStore.setState({
    search: {
      isOpen: false,
      query: "",
      replaceText: "",
      caseSensitive: false,
      wholeWord: false,
      useRegex: false,
      searchMarkdown: false,
      matchCount: 0,
      currentIndex: -1,
    },
  });
});

describe("useRemoteFind", () => {
  it("reports matches and selects the first one", async () => {
    act(() => {
      useUIStore.setState({ search: { ...search(), isOpen: true, query: "note" } });
    });
    render(<Harness html="<p>note one, note two</p>" />);
    await waitFor(() => expect(search().matchCount).toBe(2));
    expect(search().currentIndex).toBe(0);
  });

  it("keeps the current match when the DOM is re-scanned", async () => {
    act(() => {
      useUIStore.setState({ search: { ...search(), isOpen: true, query: "note" } });
    });
    const { rerender } = render(<Harness html="<p>note one, note two, note three</p>" />);
    await waitFor(() => expect(search().matchCount).toBe(3));
    act(() => useUIStore.getState().searchFindNext());
    expect(search().currentIndex).toBe(1);
    // A revision (mode switch, document reload) re-scans; the position stays.
    rerender(<Harness html="<p>note one, note two, note three</p>" />);
    await waitFor(() => expect(search().matchCount).toBe(3));
    expect(search().currentIndex).toBe(1);
  });

  it("starts a new query at its first match", async () => {
    act(() => {
      useUIStore.setState({ search: { ...search(), isOpen: true, query: "note" } });
    });
    const { rerender } = render(<Harness html="<p>note note note</p>" />);
    await waitFor(() => expect(search().matchCount).toBe(3));
    act(() => useUIStore.getState().searchFindNext());
    act(() => useUIStore.getState().searchSetQuery("o"));
    rerender(<Harness html="<p>note note note</p>" />);
    await waitFor(() => expect(search().currentIndex).toBe(0));
  });

  it("reports zero when the viewer has no readable document (HTML preview)", async () => {
    act(() => {
      useUIStore.setState({ search: { ...search(), isOpen: true, query: "note" } });
    });
    render(<Harness html="" hasDoc={false} />);
    await waitFor(() => expect(search().matchCount).toBe(0));
    expect(search().currentIndex).toBe(-1);
  });

  it("closes the search slice when the remote surface unmounts", () => {
    act(() => {
      useUIStore.setState({ search: { ...search(), isOpen: true, query: "note" } });
    });
    const { unmount } = render(<Harness html="<p>note</p>" />);
    unmount();
    expect(search().isOpen).toBe(false);
  });
});
