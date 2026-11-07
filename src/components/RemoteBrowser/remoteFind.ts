/**
 * The remote viewer's find engine — pure text matching plus the DOM mapping
 * that turns a match into a `Range`.
 *
 * Purpose: the local editor's find runs inside CodeMirror/ProseMirror, which
 * know their own text. A remote document is rendered HTML in this document,
 * so the search is over DOM text: one pass collects the text nodes and their
 * offsets, the matcher answers with plain offsets, and a second pass maps each
 * offset back to a Range the CSS Custom Highlight API can paint.
 *
 * Splitting it this way is what makes it testable: the matcher has no DOM, and
 * the mapping has no matching rules.
 *
 * @module components/RemoteBrowser/remoteFind
 */

/** The three modes the bar exposes, mirroring the local FindBar. */
export interface FindOptions {
  caseSensitive: boolean;
  wholeWord: boolean;
  useRegex: boolean;
}

/** A match in the collected text, as half-open offsets. */
export interface TextMatch {
  start: number;
  end: number;
}

/**
 * Upper bound on painted matches. A one-letter query over a large document is
 * the worst case, and the highlight registry pays for every range; the count
 * stops at this, and the user can type more.
 */
export const MAX_MATCHES = 2000;

/** A literal query, with every regex metacharacter inert. */
export function escapeRegExp(literal: string): string {
  return literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * A word character for whole-word boundaries. `\b` is ASCII-only and treats
 * every CJK character as a boundary, so `笔记` inside `我的笔记库` would count
 * as a whole-word match; the lookarounds use Unicode letters and digits, and
 * an underscore, which is what a reader means by "word" here.
 */
const WORD_CHAR = "\\p{L}\\p{N}_";

/**
 * The pattern for one query, or null when the query is empty or an invalid
 * regex. Whole-word wraps the source in Unicode-aware lookarounds — Safari
 * supports lookbehind on every macOS version this app targets.
 */
export function buildFindPattern(query: string, options: FindOptions): RegExp | null {
  if (query === "") return null;
  const source = options.useRegex ? query : escapeRegExp(query);
  const wrapped = options.wholeWord
    ? `(?<![${WORD_CHAR}])(?:${source})(?![${WORD_CHAR}])`
    : source;
  try {
    return new RegExp(wrapped, options.caseSensitive ? "gu" : "giu");
  } catch {
    // An unfinished `[` is the normal state while typing a regex; the bar says
    // "no results" rather than throwing on every keystroke.
    return null;
  }
}

/**
 * Every non-empty match of `query` in `text`, in order, at most MAX_MATCHES.
 *
 * A pattern that can match the empty string (`a*`, `^`) is advanced by hand:
 * a global regex that returns a zero-length match would otherwise hand back
 * the same index forever.
 */
export function findInText(text: string, query: string, options: FindOptions): TextMatch[] {
  const pattern = buildFindPattern(query, options);
  if (!pattern || text === "") return [];
  const matches: TextMatch[] = [];
  let hit: RegExpExecArray | null;
  while ((hit = pattern.exec(text)) !== null) {
    if (hit[0].length === 0) {
      pattern.lastIndex += 1;
      continue;
    }
    matches.push({ start: hit.index, end: hit.index + hit[0].length });
    if (matches.length >= MAX_MATCHES) break;
  }
  return matches;
}

/** One text node and the offset its content starts at in the collected text. */
export interface TextSpan {
  node: Text;
  start: number;
}

export interface CollectedText {
  text: string;
  spans: TextSpan[];
}

/**
 * The visible text under `root`, concatenated in document order, with the
 * offset of every text node. `script`/`style` and empty nodes are skipped:
 * they are not text the reader can see.
 */
export function collectText(root: Node): CollectedText {
  const spans: TextSpan[] = [];
  let text = "";
  const doc = root.ownerDocument ?? (root as Document);
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const value = (node as Text).data;
      if (value.length === 0) return NodeFilter.FILTER_REJECT;
      const parent = (node as Text).parentElement;
      if (parent?.closest("script, style")) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const textNode = node as Text;
    spans.push({ node: textNode, start: text.length });
    text += textNode.data;
  }
  return { text, spans };
}

/**
 * Map text matches back to DOM Ranges. Both lists are in document order, so
 * one forward cursor walks the spans; a match that crosses an inline element
 * (`**col**or`) starts in one node and ends in another, which Range supports.
 */
export function rangesForMatches(spans: TextSpan[], matches: TextMatch[]): Range[] {
  const ranges: Range[] = [];
  if (spans.length === 0) return ranges;
  let cursor = 0;
  for (const match of matches) {
    while (
      cursor < spans.length &&
      spans[cursor].start + spans[cursor].node.data.length <= match.start
    ) {
      cursor += 1;
    }
    const first = spans[cursor];
    if (!first) break;
    let lastIndex = cursor;
    while (
      lastIndex < spans.length &&
      spans[lastIndex].start + spans[lastIndex].node.data.length < match.end
    ) {
      lastIndex += 1;
    }
    const last = spans[lastIndex];
    if (!last) break;
    const range = first.node.ownerDocument.createRange();
    range.setStart(first.node, match.start - first.start);
    range.setEnd(last.node, match.end - last.start);
    ranges.push(range);
  }
  return ranges;
}
