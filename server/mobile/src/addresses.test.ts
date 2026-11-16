import { describe, expect, it } from "vitest";
import type { NetworkInterfaceInfo } from "node:os";
import { lanAddresses } from "./addresses";

function iface(address: string, family: "IPv4" | "IPv6" = "IPv4", internal = false): NetworkInterfaceInfo {
  return { address, family, internal, netmask: "255.255.255.0", mac: "00:00:00:00:00:00", cidr: `${address}/24` } as unknown as NetworkInterfaceInfo;
}

describe("lanAddresses", () => {
  it("keeps RFC 1918 IPv4 and nothing else", () => {
    expect(
      lanAddresses({
        en0: [iface("192.168.199.209"), iface("fe80::1", "IPv6")],
        lo0: [iface("127.0.0.1", "IPv4", true)],
        utun6: [iface("100.106.31.11")],
        en1: [iface("10.0.0.5")],
        en2: [iface("172.16.4.2"), iface("172.32.0.1")],
      }),
    ).toEqual(["192.168.199.209", "10.0.0.5", "172.16.4.2"]);
  });

  it("deduplicates and handles empty interfaces", () => {
    expect(lanAddresses({})).toEqual([]);
    expect(lanAddresses({ a: [iface("192.168.1.2")], b: [iface("192.168.1.2")] })).toEqual(["192.168.1.2"]);
  });
});
