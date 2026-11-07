/**
 * RemoteFindBar — the find UI inside a remote document.
 *
 * Behaviour under test: it renders only while the shared search slice says so,
 * seeds the query into that slice, shows "N of M" from it, Enter / ⇧Enter walk
 * the matches through the same actions the local bar uses, and Escape closes.
 *
 * @vitest-environment jsdom
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useUIStore } from "@/stores/uiStore";
import { RemoteFindBar } from "./RemoteFindBar";

const EMPTY_SEARCH = {
  isOpen: false,
  query: "",
  replaceText: "",
  caseSensitive: false,
  wholeWord: false,
  useRegex: false,
  searchMarkdown: false,
  matchCount: 0,
  currentIndex: -1,
};

beforeEach(() => {
  useUIStore.setState({ search: { ...EMPTY_SEARCH } });
});

describe("RemoteFindBar", () => {
  it("renders nothing while closed", () => {
    const { container } = render(<RemoteFindBar />);
    expect(container.firstChild).toBeNull();
  });

  it("offers a find field and no replace controls", () => {
    useUIStore.setState({ search: { ...EMPTY_SEARCH, isOpen: true } });
    render(<RemoteFindBar />);
    expect(screen.getByPlaceholderText("Find…")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("Replace…")).not.toBeInTheDocument();
  });

  it("writes the query into the shared search slice", () => {
    useUIStore.setState({ search: { ...EMPTY_SEARCH, isOpen: true } });
    render(<RemoteFindBar />);
    fireEvent.change(screen.getByPlaceholderText("Find…"), { target: { value: "笔记" } });
    expect(useUIStore.getState().search.query).toBe("笔记");
  });

  it("shows the current match out of the total", () => {
    useUIStore.setState({
      search: { ...EMPTY_SEARCH, isOpen: true, query: "note", matchCount: 3, currentIndex: 0 },
    });
    render(<RemoteFindBar />);
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  it("navigates with Enter and Shift+Enter", () => {
    useUIStore.setState({
      search: { ...EMPTY_SEARCH, isOpen: true, query: "note", matchCount: 3, currentIndex: 0 },
    });
    render(<RemoteFindBar />);
    const input = screen.getByPlaceholderText("Find…");
    fireEvent.keyDown(input, { key: "Enter" });
    expect(useUIStore.getState().search.currentIndex).toBe(1);
    fireEvent.keyDown(input, { key: "Enter", shiftKey: true });
    expect(useUIStore.getState().search.currentIndex).toBe(0);
  });

  it("closes on Escape", () => {
    useUIStore.setState({ search: { ...EMPTY_SEARCH, isOpen: true } });
    render(<RemoteFindBar />);
    fireEvent.keyDown(screen.getByPlaceholderText("Find…"), { key: "Escape" });
    expect(useUIStore.getState().search.isOpen).toBe(false);
  });
});
