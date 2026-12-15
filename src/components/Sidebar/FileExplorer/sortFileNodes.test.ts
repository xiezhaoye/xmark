import { describe, expect, it } from "vitest";
import { sortFileNodes } from "./sortFileNodes";
import type { FileNode } from "./types";

function file(name: string, size: number, modifiedMs: number): FileNode {
  return { id: `/r/${name}`, name, isFolder: false, size, modifiedMs };
}

function folder(name: string, children: FileNode[] = []): FileNode {
  return { id: `/r/${name}`, name, isFolder: true, children };
}

const TREE: FileNode[] = [
  file("b.md", 2048, 300),
  folder("docs", [file("z.md", 1, 500), file("a.md", 900, 100)]),
  file("a10.md", 512, 200),
  file("a2.md", 1024, 400),
];

const names = (nodes: FileNode[]): string[] => nodes.map((node) => node.name);

describe("sortFileNodes", () => {
  it("keeps folders first and sorts names naturally", () => {
    expect(names(sortFileNodes(TREE, "name", "asc"))).toEqual(["docs", "a2.md", "a10.md", "b.md"]);
    expect(names(sortFileNodes(TREE, "name", "desc"))).toEqual(["docs", "b.md", "a10.md", "a2.md"]);
  });

  it("sorts by modified time in both directions, folders still first", () => {
    expect(names(sortFileNodes(TREE, "modified", "asc"))).toEqual(["docs", "a10.md", "b.md", "a2.md"]);
    expect(names(sortFileNodes(TREE, "modified", "desc"))).toEqual(["docs", "a2.md", "b.md", "a10.md"]);
  });

  it("sorts by size and leaves folders on top", () => {
    expect(names(sortFileNodes(TREE, "size", "asc"))).toEqual(["docs", "a10.md", "a2.md", "b.md"]);
    expect(names(sortFileNodes(TREE, "size", "desc"))).toEqual(["docs", "b.md", "a2.md", "a10.md"]);
  });

  it("sorts each level, not just the root", () => {
    const sorted = sortFileNodes(TREE, "size", "desc");
    const docs = sorted.find((node) => node.name === "docs");
    expect(docs?.children?.map((node) => node.name)).toEqual(["a.md", "z.md"]);
  });

  it("returns new nodes and does not mutate the input", () => {
    const sorted = sortFileNodes(TREE, "name", "asc");
    expect(sorted).not.toBe(TREE);
    expect(sorted[0]).not.toBe(TREE[1]);
    expect(names(TREE)).toEqual(["b.md", "docs", "a10.md", "a2.md"]);
  });

  it("sorts entries without metadata last, never as the oldest", () => {
    const nodes = [file("dated.md", 1, 200), { id: "/r/unknown.md", name: "unknown.md", isFolder: false }];
    expect(names(sortFileNodes(nodes, "modified", "asc"))).toEqual(["dated.md", "unknown.md"]);
    expect(names(sortFileNodes(nodes, "size", "desc"))).toEqual(["dated.md", "unknown.md"]);
  });
});

it("shares already sorted levels, including children of reordered folders", () => {
  const children = [file("图2", 1, 1), file("图10", 2, 2)];
  const docs = folder("docs", children);
  const sorted = [docs, file("a", 3, 3)];
  expect(sortFileNodes(sorted, "name", "asc")).toBe(sorted);
  expect(sortFileNodes([...sorted].reverse(), "name", "asc")[0]).toBe(docs);
});
