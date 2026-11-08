/**
 * `GET /api/file?root&path` — a text file's content for the reader.
 * `POST /api/file` — the same document written back from the desktop.
 *
 * Reads are UTF-8 only (decoded strictly; a BOM is dropped). Anything else is
 * refused with `not_utf8` rather than shown as mojibake.
 *
 * The write is the one place the mobile server changes a user's file. It is
 * deliberately simple — the pairing token is the authorization, and the last
 * writer wins — but it is not casual: the same containment as every read, a
 * cap on the bytes, the file's own mode, and a temp file in the same directory
 * renamed into place so an interrupted write cannot truncate the document.
 *
 * @module routes/file
 */
import type { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import * as path from "node:path";
import { classifyFile } from "../fileKinds";
import type { RegistrySource } from "../registry";
import { apiError, resolveByRel, resolveTarget } from "./target";

/** Larger notes are refused; the desktop opens them, the phone does not. */
export const MAX_TEXT_BYTES = 5 * 1024 * 1024;

/** The JSON envelope around the text can be larger than the text (escaping). */
const MAX_WRITE_BODY = MAX_TEXT_BYTES * 2 + 64 * 1024;

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });

interface WriteBody {
  root: string;
  path: string;
  text: string;
}

/** Parse the write request, or null for anything that is not one. */
function parseWrite(raw: unknown): WriteBody | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { root, path: rel, text } = raw as Record<string, unknown>;
  if (typeof root !== "string" || typeof rel !== "string" || typeof text !== "string") return null;
  if (!root || !rel) return null;
  return { root, path: rel, text };
}

/** One entry name: no separators, no dot segments, no NUL, bounded. */
function validEntryName(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name.length > 0 &&
    name.length <= 255 &&
    name !== "." &&
    name !== ".." &&
    !name.startsWith(".") &&
    !name.includes("/") &&
    !name.includes("\\") &&
    !name.includes("\u0000")
  );
}

/** A kind the reader can open can be written back; images and PDFs cannot. */
function isWritableKind(abs: string): boolean {
  const kind = classifyFile(abs);
  return kind === "markdown" || kind === "text" || kind === "html";
}

export function registerFile(app: Hono, registry: RegistrySource): void {
  app.get("/api/file", async (c) => {
    const target = await resolveTarget(c, registry);
    if (target instanceof Response) return target;
    if (!target.stats.isFile()) return apiError(c, 404, "not_found");
    const kind = classifyFile(target.abs);
    if (kind !== "markdown" && kind !== "text" && kind !== "html") return apiError(c, 415, "unsupported_kind");
    if (target.stats.size > MAX_TEXT_BYTES) return apiError(c, 413, "too_large");

    let text: string;
    try {
      text = decoder.decode(await readFile(target.abs));
    } catch {
      return apiError(c, 415, "not_utf8");
    }
    return c.json({ text, kind: kind === "markdown" ? "markdown" : "text", size: target.stats.size, mtime: Math.round(target.stats.mtimeMs) });
  });

  // Create an empty file or a folder in a shared directory. The tree view's
  // "New File"/"New Folder" is the only caller; a name may not leave the
  // directory, and an existing entry is refused rather than overwritten.
  app.post("/api/entry", async (c) => {
    const body = (await c.req.json().catch(() => null)) as
      | { root?: unknown; dir?: unknown; name?: unknown; kind?: unknown }
      | null;
    if (!body || typeof body.root !== "string" || typeof body.dir !== "string") {
      return apiError(c, 400, "bad_request");
    }
    if (body.kind !== "file" && body.kind !== "dir") return apiError(c, 400, "bad_request");
    if (!validEntryName(body.name)) return apiError(c, 400, "bad_name");

    const parent = await resolveByRel(registry, body.root, body.dir);
    if (parent instanceof Response) return parent;
    if (!parent.stats.isDirectory()) return apiError(c, 404, "not_found");

    const abs = path.join(parent.abs, body.name);
    try {
      if (body.kind === "dir") await mkdir(abs);
      else await writeFile(abs, "", { flag: "wx" });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      return code === "EEXIST" ? apiError(c, 409, "exists") : apiError(c, 409, "create_failed");
    }
    const after = await stat(abs);
    const relPath = parent.rel ? `${parent.rel}/${body.name}` : body.name;
    return c.json({
      name: body.name,
      kind: body.kind === "dir" ? "dir" : (classifyFile(body.name) ?? "other"),
      relPath,
      size: after.size,
      mtime: Math.round(after.mtimeMs),
    });
  });

  // Bounded WHILE the body is read: a forged or absent Content-Length must not
  // let a client buffer an unbounded document before the text size is checked.
  app.post(
    "/api/file",
    bodyLimit({ maxSize: MAX_WRITE_BODY, onError: (c) => apiError(c, 413, "too_large") }),
    async (c) => {
      const body = parseWrite(await c.req.json().catch(() => null));
      if (!body) return apiError(c, 400, "bad_request");

      const target = await resolveByRel(registry, body.root, body.path);
      if (target instanceof Response) return target;
      if (!target.stats.isFile()) return apiError(c, 404, "not_found");
      if (!isWritableKind(target.abs)) return apiError(c, 415, "unsupported_kind");

      const bytes = Buffer.from(body.text, "utf8");
      if (bytes.length > MAX_TEXT_BYTES) return apiError(c, 413, "too_large");

      // Same directory, so the rename is atomic on one filesystem; the file's
      // own mode, so a 0600 note does not become world-readable on save.
      const temp = `${target.abs}.xmark-save-${process.pid}-${randomUUID()}`;
      try {
        await writeFile(temp, bytes, { mode: target.stats.mode & 0o777 });
        await rename(temp, target.abs);
      } catch {
        await rm(temp, { force: true });
        return apiError(c, 409, "write_failed");
      }
      const after = await stat(target.abs);
      return c.json({ size: after.size, mtime: Math.round(after.mtimeMs) });
    },
  );
}
