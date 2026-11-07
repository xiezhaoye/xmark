/**
 * Which view modes each remote kind offers.
 *
 * Images and kinds the server cannot serve must offer none (the mode toggle
 * would otherwise appear over a picture); every served text kind can be
 * edited, markdown keeps its rendered preview beside the draft.
 */
import { describe, expect, it } from "vitest";
import { remoteModesFor } from "./RemoteViewer";

describe("remoteModesFor", () => {
  it("offers all four modes for markdown", () => {
    expect(remoteModesFor("笔记/一条.md")).toEqual(["preview", "split", "source", "edit"]);
    expect(remoteModesFor("a.mdx")).toContain("edit");
  });

  it("offers preview, source and edit for HTML", () => {
    expect(remoteModesFor("page.html")).toEqual(["preview", "source", "edit"]);
  });

  it("offers source and edit for other text kinds", () => {
    expect(remoteModesFor("data.json")).toEqual(["source", "edit"]);
    expect(remoteModesFor("run.sh")).toEqual(["source", "edit"]);
  });

  it("offers no mode toggle for images or unsupported kinds", () => {
    expect(remoteModesFor("photo.png")).toEqual([]);
    expect(remoteModesFor("scan.heic")).toEqual([]);
    expect(remoteModesFor("doc.pdf")).toEqual([]);
    expect(remoteModesFor("README")).toEqual([]);
  });
});
