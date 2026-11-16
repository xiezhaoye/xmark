/**
 * Which address to dial: the server's LAN address when it answers, otherwise
 * the address it was paired at (Tailscale / `.ts.net`).
 *
 * The server advertises its LAN addresses with `/api/workspaces`, so a desktop
 * paired over Tailscale learns them without a second pairing. A LAN attempt is
 * bounded by a short probe: a stale DHCP address must not hold up opening a
 * folder for the transport's full 15-second timeout. The probe also proves the
 * token still belongs to the server at that address, which a bare TCP check
 * would not.
 *
 * @coordinates-with stores/remoteServersStore.ts — lanHost + host
 * @coordinates-with components/RemoteBrowser/RemoteShell.tsx — the caller
 * @module services/remoteServers/resolve
 */

import type { RemoteServer } from "@/stores/remoteServersStore";
import { remoteHealth, type RemoteConnection } from "./client";

/** How long a LAN candidate may take before the paired host wins. */
export const LAN_PROBE_TIMEOUT_MS = 1500;

export interface ResolvedConnection {
  connection: RemoteConnection;
  /** The paired host, kept for a mid-session fallback. */
  fallbackHost: string;
}

function probe(connection: RemoteConnection): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (healthy: boolean) => {
      if (settled) return;
      settled = true;
      resolve(healthy);
    };
    // The transport call is not cancellable; the race only decides which
    // address is used now. A late answer is ignored.
    remoteHealth(connection).then(
      () => done(true),
      () => done(false),
    );
    setTimeout(() => done(false), LAN_PROBE_TIMEOUT_MS);
  });
}

export async function resolveServerConnection(server: RemoteServer): Promise<ResolvedConnection> {
  const base = { port: server.port, token: server.token };
  const fallbackHost = server.host;
  const lan = server.lanHost?.trim();
  if (!lan || lan === fallbackHost) {
    return { connection: { ...base, host: fallbackHost }, fallbackHost };
  }
  const candidate = { ...base, host: lan };
  if (await probe(candidate)) return { connection: candidate, fallbackHost };
  return { connection: { ...base, host: fallbackHost }, fallbackHost };
}
