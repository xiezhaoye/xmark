import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chmod, readFile, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { makeTestApp, readJson } from "../testFixtures.testUtils";
import { MAX_TEXT_BYTES } from "./file";

let t: Awaited<ReturnType<typeof makeTestApp>>;
beforeEach(async () => (t = await makeTestApp()));
afterEach(() => t.cleanup());

const file = (rel: string) => t.get(`/api/file?root=${t.rootId}&path=${encodeURIComponent(rel)}`);

describe("GET /api/file", () => {
  it("returns markdown text with size and mtime", async () => {
    await writeFile(path.join(t.wiki, "中文.md"), "# 标题\n");
    const res = await file("中文.md");
    expect(res.status).toBe(200);
    expect(await readJson(res)).toEqual({ text: "# 标题\n", kind: "markdown", size: Buffer.byteLength("# 标题\n"), mtime: expect.any(Number) });
  });

  it("strips a UTF-8 BOM", async () => {
    await writeFile(path.join(t.wiki, "bom.md"), "﻿hi");
    expect((await readJson(await file("bom.md"))).text).toBe("hi");
  });

  it("serves plain-text kinds too", async () => {
    await writeFile(path.join(t.wiki, "a.yml"), "k: v\n");
    expect((await readJson(await file("a.yml"))).kind).toBe("text");
  });

  it("returns an empty file as empty text", async () => {
    await writeFile(path.join(t.wiki, "empty.md"), "");
    expect((await readJson(await file("empty.md"))).text).toBe("");
  });

  it("refuses non-UTF-8 content", async () => {
    await writeFile(path.join(t.wiki, "gbk.md"), Buffer.from([0xd6, 0xd0, 0xce, 0xc4]));
    const res = await file("gbk.md");
    expect(res.status).toBe(415);
    expect((await readJson(res)).error).toBe("not_utf8");
  });

  it("refuses images and unsupported kinds", async () => {
    await writeFile(path.join(t.wiki, "p.png"), "x");
    await writeFile(path.join(t.wiki, "c.mp4"), "x");
    expect((await file("p.png")).status).toBe(415);
    expect((await file("c.mp4")).status).toBe(415);
  });

  it("refuses files over the cap", async () => {
    await writeFile(path.join(t.wiki, "big.md"), Buffer.alloc(MAX_TEXT_BYTES + 1, 0x61));
    const res = await file("big.md");
    expect(res.status).toBe(413);
    expect((await readJson(res)).error).toBe("too_large");
  });

  it("returns 404 for a directory or a missing file", async () => {
    expect((await file("")).status).toBe(404);
    expect((await file("nope.md")).status).toBe(404);
  });
});

describe("POST /api/file", () => {
  const write = (rel: string, text: unknown, root = t.rootId) =>
    t.app.request("/api/file", {
      method: "POST",
      headers: { Authorization: `Bearer ${t.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ root, path: rel, text }),
    });

  it("writes the document atomically and reports its new size and mtime", async () => {
    await writeFile(path.join(t.wiki, "note.md"), "old\n");
    const res = await write("note.md", "# 新的标题\n正文\n");
    expect(res.status).toBe(200);
    const body = await readJson(res);
    expect(body.size).toBe(Buffer.byteLength("# 新的标题\n正文\n"));
    expect(body.mtime).toBeGreaterThan(0);
    expect(await readFile(path.join(t.wiki, "note.md"), "utf8")).toBe("# 新的标题\n正文\n");
    // The route the reader uses sees the new text too.
    expect((await readJson(await file("note.md"))).text).toBe("# 新的标题\n正文\n");
  });

  it("keeps the file's own mode", async () => {
    await writeFile(path.join(t.wiki, "private.md"), "a");
    await chmod(path.join(t.wiki, "private.md"), 0o600);
    expect((await write("private.md", "b")).status).toBe(200);
    expect((await stat(path.join(t.wiki, "private.md"))).mode & 0o777).toBe(0o600);
  });

  it("refuses a kind the reader cannot open", async () => {
    await writeFile(path.join(t.wiki, "p.png"), "x");
    expect((await write("p.png", "y")).status).toBe(415);
  });

  it("refuses a missing file, a directory and a traversal", async () => {
    expect((await write("nope.md", "x")).status).toBe(404);
    expect((await write("", "x")).status).toBe(400);
    expect((await write("../outside.md", "x")).status).toBe(400);
  });

  it("refuses a malformed body and unknown roots", async () => {
    const bad = await t.app.request("/api/file", {
      method: "POST",
      headers: { Authorization: `Bearer ${t.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ root: t.rootId, path: "a.md" }),
    });
    expect(bad.status).toBe(400);
    expect((await write("a.md", "x", "nope")).status).toBe(404);
  });

  it("refuses text over the cap", async () => {
    await writeFile(path.join(t.wiki, "note.md"), "a");
    const res = await write("note.md", "a".repeat(MAX_TEXT_BYTES + 1));
    expect(res.status).toBe(413);
    // The original is untouched.
    expect(await readFile(path.join(t.wiki, "note.md"), "utf8")).toBe("a");
  });
});

describe("POST /api/entry", () => {
  const create = (dir: string, name: string, kind: unknown, root = t.rootId) =>
    t.app.request("/api/entry", {
      method: "POST",
      headers: { Authorization: `Bearer ${t.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ root, dir, name, kind }),
    });

  it("creates an empty file and a folder", async () => {
    const file = await create("", "fresh.md", "file");
    expect(file.status).toBe(200);
    expect(await readJson(file)).toEqual({
      name: "fresh.md",
      kind: "markdown",
      relPath: "fresh.md",
      size: 0,
      mtime: expect.any(Number),
    });
    expect(await readFile(path.join(t.wiki, "fresh.md"), "utf8")).toBe("");

    const dir = await create("", "fresh-dir", "dir");
    expect(dir.status).toBe(200);
    expect((await readJson(dir)).kind).toBe("dir");
    expect((await stat(path.join(t.wiki, "fresh-dir"))).isDirectory()).toBe(true);

    const nested = await create("fresh-dir", "inside.txt", "file");
    expect((await readJson(nested)).relPath).toBe("fresh-dir/inside.txt");
  });

  it("refuses an existing entry instead of overwriting it", async () => {
    await writeFile(path.join(t.wiki, "taken.md"), "keep me");
    const res = await create("", "taken.md", "file");
    expect(res.status).toBe(409);
    expect((await readJson(res)).error).toBe("exists");
    expect(await readFile(path.join(t.wiki, "taken.md"), "utf8")).toBe("keep me");
  });

  it.each([
    ["empty name", "", "file", 400, "bad_name"],
    ["dot name", ".", "file", 400, "bad_name"],
    ["parent", "..", "dir", 400, "bad_name"],
    ["hidden", ".secret", "file", 400, "bad_name"],
    ["slash", "a/b.md", "file", 400, "bad_name"],
    ["backslash", "a\\b.md", "file", 400, "bad_name"],
  ])("%s → %i %s", async (_label, name, kind, status, error) => {
    const res = await create("", name, kind);
    expect(res.status).toBe(status);
    expect((await readJson(res)).error).toBe(error);
  });

  it("refuses a missing parent directory", async () => {
    const res = await create("nope", "x.md", "file");
    expect(res.status).toBe(404);
    expect((await readJson(res)).error).toBe("not_found");
  });

  it("refuses an unknown kind", async () => {
    expect((await create("", "x.md", "symlink")).status).toBe(400);
  });
});
