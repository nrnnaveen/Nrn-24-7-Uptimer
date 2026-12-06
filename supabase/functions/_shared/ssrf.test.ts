import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  isPrivateOrReservedIp,
  validateUrlSyntax,
  validateUrlWithDns,
} from "./ssrf.ts";

Deno.test("isPrivateOrReservedIp blocks loopback, RFC1918, metadata, and IPv6 private ranges", () => {
  assertEquals(isPrivateOrReservedIp("127.0.0.1"), true);
  assertEquals(isPrivateOrReservedIp("10.0.0.5"), true);
  assertEquals(isPrivateOrReservedIp("172.16.0.1"), true);
  assertEquals(isPrivateOrReservedIp("172.31.255.255"), true);
  assertEquals(isPrivateOrReservedIp("192.168.1.1"), true);
  assertEquals(isPrivateOrReservedIp("169.254.169.254"), true);
  assertEquals(isPrivateOrReservedIp("100.64.0.1"), true);
  assertEquals(isPrivateOrReservedIp("0.0.0.0"), true);
  assertEquals(isPrivateOrReservedIp("::1"), true);
  assertEquals(isPrivateOrReservedIp("fe80::1"), true);
  assertEquals(isPrivateOrReservedIp("fc00::1"), true);
  assertEquals(isPrivateOrReservedIp("::ffff:127.0.0.1"), true);
  assertEquals(isPrivateOrReservedIp("::ffff:169.254.169.254"), true);
});

Deno.test("isPrivateOrReservedIp allows public IPv4 and IPv6 addresses", () => {
  assertEquals(isPrivateOrReservedIp("1.1.1.1"), false);
  assertEquals(isPrivateOrReservedIp("8.8.8.8"), false);
  assertEquals(isPrivateOrReservedIp("172.32.0.1"), false);
  assertEquals(isPrivateOrReservedIp("2606:4700:4700::1111"), false);
});

Deno.test("validateUrlSyntax rejects unsafe schemes, ports, credentials, and localhost", () => {
  assertEquals(validateUrlSyntax("ftp://example.com").ok, false);
  assertEquals(validateUrlSyntax("file:///etc/passwd").ok, false);
  assertEquals(validateUrlSyntax("http://localhost:3000").ok, false);
  assertEquals(validateUrlSyntax("https://api.internal/health").ok, false);
  assertEquals(validateUrlSyntax("http://metadata.google.internal/computeMetadata/v1/").ok, false);
  assertEquals(validateUrlSyntax("https://user:pass@example.com").ok, false);
  assertEquals(validateUrlSyntax("https://example.com:22").ok, false);
  assertEquals(validateUrlSyntax("https://example.com:6379").ok, false);
  assertEquals(validateUrlSyntax("https://example.onrender.com").ok, true);
  assertEquals(validateUrlSyntax("https://example.onrender.com:8443/health").ok, true);
});

Deno.test("validateUrlWithDns blocks domains resolving to private IPs", async () => {
  const privateDns = async (_host: string, type: "A" | "AAAA") =>
    type === "A" ? ["127.0.0.1"] : [];
  const res = await validateUrlWithDns("https://evil-rebind.example.com", privateDns);
  assertEquals(res.ok, false);

  const publicDns = async (_host: string, type: "A" | "AAAA") =>
    type === "A" ? ["216.24.57.1"] : [];
  const okRes = await validateUrlWithDns("https://my-app.onrender.com", publicDns);
  assertEquals(okRes.ok, true);
});
