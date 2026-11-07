import { afterEach, describe, expect, it, vi } from "vitest";
import { registerActiveRemoteSave, saveActiveRemoteDocument } from "./activeSave";

afterEach(() => registerActiveRemoteSave(null));

describe("activeSave", () => {
  it("is inert until an editor registers", () => {
    expect(saveActiveRemoteDocument()).toBe(false);
  });

  it("reports that a remote draft consumed the save", () => {
    const saver = vi.fn(() => true);
    registerActiveRemoteSave(saver);
    expect(saveActiveRemoteDocument()).toBe(true);
    expect(saver).toHaveBeenCalledTimes(1);
  });

  it("falls back to the local path after the editor unmounts", () => {
    registerActiveRemoteSave(() => true);
    registerActiveRemoteSave(null);
    expect(saveActiveRemoteDocument()).toBe(false);
  });
});
