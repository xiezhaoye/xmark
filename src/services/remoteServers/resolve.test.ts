/**
 * Choosing an address: LAN when it answers, the paired host otherwise.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RemoteServer } from "@/stores/remoteServersStore";
import { LAN_PROBE_TIMEOUT_MS, resolveServerConnection } from "./resolve";

const client = vi.hoisted(() => ({ remoteHealth: vi.fn() }));
vi.mock("./client", () => client);

const SERVER: RemoteServer = {
  id: "s1",
  name: "Studio",
  host: "100.106.31.11",
  port: 8740,
  token: "t".repeat(32),
};

beforeEach(() => {
  vi.clearAllMocks();
  client.remoteHealth.mockResolvedValue({ ok: true, version: "1" });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("resolveServerConnection", () => {
  it("uses the paired host when no LAN address is known", async () => {
    const resolved = await resolveServerConnection(SERVER);
    expect(resolved.connection.host).toBe(SERVER.host);
    expect(resolved.fallbackHost).toBe(SERVER.host);
    expect(client.remoteHealth).not.toHaveBeenCalled();
  });

  it("prefers the LAN address when the probe succeeds", async () => {
    const resolved = await resolveServerConnection({ ...SERVER, lanHost: "192.168.199.209" });
    expect(resolved.connection.host).toBe("192.168.199.209");
    expect(resolved.fallbackHost).toBe(SERVER.host);
    expect(client.remoteHealth).toHaveBeenCalledWith(expect.objectContaining({ host: "192.168.199.209" }));
  });

  it("falls back to the paired host when the LAN probe fails", async () => {
    client.remoteHealth.mockRejectedValueOnce(new Error("no route"));
    const resolved = await resolveServerConnection({ ...SERVER, lanHost: "192.168.199.209" });
    expect(resolved.connection.host).toBe(SERVER.host);
  });

  it("does not wait longer than the probe budget for a silent LAN address", async () => {
    vi.useFakeTimers();
    client.remoteHealth.mockReturnValue(new Promise(() => {}));
    const pending = resolveServerConnection({ ...SERVER, lanHost: "192.168.199.209" });
    await vi.advanceTimersByTimeAsync(LAN_PROBE_TIMEOUT_MS);
    expect((await pending).connection.host).toBe(SERVER.host);
  });

  it("treats a LAN address equal to the paired one as no choice", async () => {
    const resolved = await resolveServerConnection({ ...SERVER, lanHost: ` ${SERVER.host} ` });
    expect(resolved.connection.host).toBe(SERVER.host);
    expect(client.remoteHealth).not.toHaveBeenCalled();
  });
});
