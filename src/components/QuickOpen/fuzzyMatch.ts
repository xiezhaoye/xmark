/**
 * Purpose: Path-aware fuzzy matching for Quick Open file search.
 * @coordinates-with QuickOpen UI components
 * @module components/QuickOpen/fuzzyMatch
 */

/** Result of a fuzzy match with score, matched character indices, and optional path indices. */
export interface FuzzyMatchResult {
  score: number;
  indices: number[];
  pathIndices?: number[];
}

const SCORE_FIRST_CHAR = 8;
const SCORE_CONSECUTIVE = 5;
const SCORE_WORD_BOUNDARY = 10;
const SCORE_EXACT_PREFIX = 25;
const PENALTY_GAP = -1;
const FILENAME_WEIGHT = 3;

function isWordBoundary(target: string, i: number): boolean {
  if (i === 0) return true;
  const prev = target[i - 1];
  if ("-_. /".includes(prev)) return true;
  const cur = target[i];
  if (cur >= "A" && cur <= "Z" && prev >= "a" && prev <= "z") return true;
  return false;
}

function scoreSubsequence(
  queryLower: string,
  targetLower: string,
  target: string,
  indices?: number[],
): number | null {
  let qi = 0;
  let score = 0;
  let lastMatchIdx = -1;

  for (let ti = 0; ti < targetLower.length && qi < queryLower.length; ti++) {
    if (targetLower[ti] === queryLower[qi]) {
      indices?.push(ti);
      score += 1; // base score per match
      if (ti === 0) score += SCORE_FIRST_CHAR;
      if (lastMatchIdx >= 0 && ti === lastMatchIdx + 1) score += SCORE_CONSECUTIVE;
      if (isWordBoundary(target, ti)) score += SCORE_WORD_BOUNDARY;
      if (lastMatchIdx >= 0) score += (ti - lastMatchIdx - 1) * PENALTY_GAP;
      lastMatchIdx = ti;
      qi++;
    }
  }

  if (qi < queryLower.length) return null;

  if (targetLower.startsWith(queryLower)) score += SCORE_EXACT_PREFIX;

  return score;
}

function matchWithPathSegments(
  query: string,
  filename: string,
  relPath?: string,
  indices?: number[],
): number | null {
  const parts = query.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  const filePart = parts[parts.length - 1];
  const dirParts = parts.slice(0, -1);

  const fileResult = scoreSubsequence(filePart.toLowerCase(), filename.toLowerCase(), filename, indices);
  /* v8 ignore next -- @preserve reason: null return when path-style query's file part doesn't match; covered by non-path fuzzyMatch tests */
  if (fileResult === null) return null;

  if (dirParts.length > 0 && relPath) {
    const pathDirs = relPath.split("/").slice(0, -1);
    let pi = 0;
    for (const dq of dirParts) {
      let found = false;
      while (pi < pathDirs.length) {
        if (scoreSubsequence(dq.toLowerCase(), pathDirs[pi].toLowerCase(), pathDirs[pi]) !== null) {
          pi++;
          found = true;
          break;
        }
        pi++;
      }
      if (!found) return null;
    }
  } else if (dirParts.length > 0) {
    return null;
  }

  return fileResult * FILENAME_WEIGHT;
}

function matchScore(
  query: string,
  filename: string,
  relPath?: string,
  indices?: number[],
  pathIndices?: number[],
): number | null {
  if (!query) return null;
  if (query.includes("/")) return matchWithPathSegments(query, filename, relPath, indices);

  const lower = query.toLowerCase();
  const file = scoreSubsequence(lower, filename.toLowerCase(), filename, indices);
  const path = relPath ? scoreSubsequence(lower, relPath.toLowerCase(), relPath, pathIndices) : null;
  const combined = (file ?? 0) * FILENAME_WEIGHT + (path ?? 0);
  if (combined <= 0) return null;
  // A failed subsequence may have recorded a partial highlight.
  if (file === null && indices) indices.length = 0;
  if (path === null && pathIndices) pathIndices.length = 0;
  return combined;
}

/** Rank candidates without allocating highlight arrays for every file. */
export function fuzzyScore(query: string, filename: string, relPath?: string): number | null {
  return matchScore(query, filename, relPath);
}

/** Collect highlights only for the rows that will be displayed. */
export function fuzzyMatch(query: string, filename: string, relPath?: string): FuzzyMatchResult | null {
  const indices: number[] = [];
  const pathIndices: number[] = [];
  const score = matchScore(query, filename, relPath, indices, pathIndices);
  if (score === null) return null;
  return pathIndices.length ? { score, indices, pathIndices } : { score, indices };
}
