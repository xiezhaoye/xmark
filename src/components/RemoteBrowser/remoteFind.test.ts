/**
 * The remote find engine: matching rules and the DOM range mapping.
 *
 * Behaviour under test: literal and regex queries, case and whole-word modes
 * (Unicode-aware, so CJK is not a string of word boundaries), invalid and
 * zero-length patterns degrading to "no matches" instead of throwing, the
 * match cap, and a match that spans inline elements mapping to one Range.
 *
 * @vitest-environment jsdom
 */
import { describe, expect, it } from "vitest";
import {
  MAX_MATCHES,
  buildFindPattern,
  collectText,
  findInText,
  rangesForMatches,
} from "./remoteFind";

const literal = { caseSensitive: false, wholeWord: false, useRegex: false };

describe("buildFindPattern", () => {
  it("returns null for an empty query", () => {
    expect(buildFindPattern("", literal)).toBeNull();
  });

  it("treats metacharacters as text in a literal query", () => {
    const pattern = buildFindPattern("a.b(c)", literal);
    expect(pattern?.source).toContain("a\\.b\\(c\\)");
    expect(findInText("a.b(c) axb(c)", "a.b(c)", literal)).toHaveLength(1);
  });

  it("returns null for an unfinished regex instead of throwing", () => {
    expect(findInText("aaa", "a[", { ...literal, useRegex: true })).toEqual([]);
  });
});

describe("findInText", () => {
  it("finds every occurrence, ignoring case by default", () => {
    expect(findInText("Note note NOTE", "note", literal)).toEqual([
      { start: 0, end: 4 },
      { start: 5, end: 9 },
      { start: 10, end: 14 },
    ]);
  });

  it("honours case sensitivity", () => {
    expect(findInText("Note note", "note", { ...literal, caseSensitive: true })).toEqual([
      { start: 5, end: 9 },
    ]);
  });

  it("finds CJK substrings", () => {
    expect(findInText("我的笔记库里有一条笔记", "笔记", literal)).toHaveLength(2);
  });

  it("whole-word does not treat CJK characters as boundaries", () => {
    // Without Unicode boundaries, 笔记 inside 我的笔记库 would match.
    expect(findInText("我的笔记库", "笔记", { ...literal, wholeWord: true })).toEqual([]);
    expect(findInText("一条 笔记 是这样", "笔记", { ...literal, wholeWord: true })).toHaveLength(1);
  });

  it("whole-word matches around punctuation and underscores", () => {
    const text = "cat, cat_ and cat.";
    expect(findInText(text, "cat", { ...literal, wholeWord: true })).toEqual([
      { start: 0, end: 3 },
      { start: 14, end: 17 },
    ]);
  });

  it("supports regex groups and case-insensitive flags", () => {
    expect(findInText("id=12 id=345", "id=(\\d+)", { ...literal, useRegex: true })).toEqual([
      { start: 0, end: 5 },
      { start: 6, end: 12 },
    ]);
  });

  it("advances past a zero-length pattern instead of looping forever", () => {
    expect(findInText("abc", "a*", { ...literal, useRegex: true })).toEqual([
      { start: 0, end: 1 },
    ]);
    expect(findInText("abc", "^", { ...literal, useRegex: true })).toEqual([]);
  });

  it("stops at the match cap", () => {
    const matches = findInText("a".repeat(MAX_MATCHES + 50), "a", literal);
    expect(matches).toHaveLength(MAX_MATCHES);
  });
});

describe("collectText and rangesForMatches", () => {
  function doc(markup: string): HTMLElement {
    const root = document.createElement("div");
    root.innerHTML = markup;
    return root;
  }

  it("collects visible text in document order and skips style/script", () => {
    const root = doc("<p>Hello <b>world</b></p><style>.x{}</style><p>again</p>");
    const { text } = collectText(root);
    expect(text).toBe("Hello worldagain");
  });

  it("maps a match that spans inline elements to one Range", () => {
    const root = doc("<p>Hello <b>world</b> again</p>");
    const { text, spans } = collectText(root);
    const [match] = findInText(text, "lo wor", literal);
    const [range] = rangesForMatches(spans, [match]);
    expect(range.toString()).toBe("lo wor");
  });

  it("maps matches at node boundaries", () => {
    const root = doc("<p>alpha</p><p>beta</p>");
    const { text, spans } = collectText(root);
    const matches = findInText(text, "abet", literal);
    expect(matches).toHaveLength(1);
    expect(rangesForMatches(spans, matches)[0].toString()).toBe("abet");
  });

  it("returns no ranges when there are no spans", () => {
    expect(rangesForMatches([], [{ start: 0, end: 1 }])).toEqual([]);
  });
});
