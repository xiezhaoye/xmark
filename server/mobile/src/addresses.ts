/**
 * The machine's LAN addresses, as a string a paired desktop can dial.
 *
 * The server may bind every interface (`XMARK_MOBILE_LAN=1`); a client that
 * paired over Tailscale can then be told where the same server lives at home
 * and prefer that address. Only RFC 1918 IPv4 is listed: the Tailscale address
 * is what the client already has, and a public address is not something this
 * server should advertise.
 *
 * @module addresses
 */

import { networkInterfaces, type NetworkInterfaceInfo } from "node:os";

type Interfaces = NodeJS.Dict<NetworkInterfaceInfo[]>;

function isPrivateIPv4(address: string): boolean {
  const octets = address.split(".").map(Number);
  if (octets.length !== 4 || octets.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b] = octets;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** LAN IPv4 addresses of this machine, in interface order, deduplicated. */
export function lanAddresses(interfaces: Interfaces = networkInterfaces()): string[] {
  const out: string[] = [];
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family !== "IPv4" || entry.internal) continue;
      if (!isPrivateIPv4(entry.address)) continue;
      if (!out.includes(entry.address)) out.push(entry.address);
    }
  }
  return out;
}
