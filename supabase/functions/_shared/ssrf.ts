// SSRF Protection & URL Validation for Nrn 24/7 Uptime Edge Functions

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const ALLOWED_PORTS = new Set(["", "80", "443", "8080", "8443"]);

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata.google.internal",
  "metadata",
  "169.254.169.254",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".localdomain",
  ".arpa",
];

/**
 * Parse an IPv4 address string into a 32-bit unsigned integer.
 * Returns null if not a valid dotted-quad IPv4 address.
 */
export function parseIPv4(ip: string): number | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let result = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const num = Number(part);
    if (num < 0 || num > 255) return null;
    result = (result << 8) | num;
  }
  return result >>> 0;
}

function inIPv4Cidr(ipNum: number, baseIp: string, prefixLen: number): boolean {
  const base = parseIPv4(baseIp);
  if (base === null) return false;
  const mask = prefixLen === 0 ? 0 : (~0 << (32 - prefixLen)) >>> 0;
  return (ipNum & mask) === (base & mask);
}

export function isPrivateOrReservedIPv4(ip: string): boolean {
  const num = parseIPv4(ip);
  if (num === null) return false;

  const blockedCidrs: Array<[string, number]> = [
    ["0.0.0.0", 8],       // "This" network
    ["10.0.0.0", 8],      // Private RFC1918
    ["100.64.0.0", 10],   // Carrier-grade NAT (RFC6598)
    ["127.0.0.0", 8],     // Loopback
    ["169.254.0.0", 16],  // Link-local & cloud metadata
    ["172.16.0.0", 12],   // Private RFC1918
    ["192.0.0.0", 24],    // IETF protocol assignments
    ["192.0.2.0", 24],    // TEST-NET-1
    ["192.168.0.0", 16],  // Private RFC1918
    ["198.18.0.0", 15],   // Benchmarking
    ["198.51.100.0", 24], // TEST-NET-2
    ["203.0.113.0", 24],  // TEST-NET-3
    ["224.0.0.0", 4],     // Multicast
    ["240.0.0.0", 4],     // Reserved / Broadcast
  ];

  return blockedCidrs.some(([base, prefix]) => inIPv4Cidr(num, base, prefix));
}

function expandIPv6(rawIp: string): number[] | null {
  const ip = rawIp.replace(/^\[|\]$/g, "").split("%")[0].toLowerCase();
  if (!ip.includes(":")) return null;

  // Handle IPv4-mapped IPv6 like ::ffff:127.0.0.1
  const lastColon = ip.lastIndexOf(":");
  const tail = ip.slice(lastColon + 1);
  let normalized = ip;
  if (tail.includes(".")) {
    const v4 = parseIPv4(tail);
    if (v4 === null) return null;
    const hi = ((v4 >>> 16) & 0xffff).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    normalized = `${ip.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = normalized.split("::");
  if (halves.length > 2) return null;

  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":") : [];

  if (halves.length === 1 && left.length !== 8) return null;
  if (halves.length === 2 && left.length + right.length >= 8) return null;

  const missing = halves.length === 2 ? 8 - (left.length + right.length) : 0;
  const groups = [...left, ...Array(missing).fill("0"), ...right];
  if (groups.length !== 8) return null;

  const words: number[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    words.push(parseInt(g, 16));
  }
  return words;
}

export function isPrivateOrReservedIPv6(ip: string): boolean {
  const words = expandIPv6(ip);
  if (!words) return false;

  // :: (unspecified) and ::1 (loopback)
  const isAllZeroExceptLast = words.slice(0, 7).every((w) => w === 0);
  if (isAllZeroExceptLast && (words[7] === 0 || words[7] === 1)) return true;

  // ::ffff:0:0/96 (IPv4-mapped IPv6)
  if (
    words[0] === 0 &&
    words[1] === 0 &&
    words[2] === 0 &&
    words[3] === 0 &&
    words[4] === 0 &&
    words[5] === 0xffff
  ) {
    const v4 = `${(words[6] >> 8) & 0xff}.${words[6] & 0xff}.${(words[7] >> 8) & 0xff}.${words[7] & 0xff}`;
    return isPrivateOrReservedIPv4(v4);
  }

  // fc00::/7 (Unique Local Addresses)
  if ((words[0] & 0xfe00) === 0xfc00) return true;

  // fe80::/10 (Link-local)
  if ((words[0] & 0xffc0) === 0xfe80) return true;

  // ff00::/8 (Multicast)
  if ((words[0] & 0xff00) === 0xff00) return true;

  // 2001:db8::/32 (Documentation)
  if (words[0] === 0x2001 && words[1] === 0x0db8) return true;

  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.replace(/^\[|\]$/g, "").trim();
  if (parseIPv4(cleaned) !== null) {
    return isPrivateOrReservedIPv4(cleaned);
  }
  if (cleaned.includes(":")) {
    return isPrivateOrReservedIPv6(cleaned);
  }
  return false;
}

export type UrlValidationResult =
  | { ok: true; url: URL }
  | { ok: false; error: string };

export function validateUrlSyntax(rawUrl: string): UrlValidationResult {
  if (!rawUrl || rawUrl.length > 2048) {
    return { ok: false, error: "URL must be between 1 and 2048 characters." };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: "Invalid URL format." };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { ok: false, error: "Only HTTP and HTTPS URLs are allowed." };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: "URLs with embedded credentials are not allowed." };
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    return {
      ok: false,
      error: `Port ${parsed.port} is not allowed. Supported ports: 80, 443, 8080, 8443.`,
    };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (!hostname) {
    return { ok: false, error: "URL must contain a valid hostname." };
  }

  if (BLOCKED_HOSTNAMES.has(hostname)) {
    return { ok: false, error: "Internal or loopback hostnames are not allowed." };
  }

  if (BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) {
    return { ok: false, error: "Internal or local domain suffixes are not allowed." };
  }

  const bareHost = hostname.replace(/^\[|\]$/g, "");
  if (parseIPv4(bareHost) !== null || bareHost.includes(":")) {
    if (isPrivateOrReservedIp(bareHost)) {
      return { ok: false, error: "Private, loopback, or reserved IP addresses are not allowed." };
    }
  }

  return { ok: true, url: parsed };
}

export type DnsResolver = (
  hostname: string,
  recordType: "A" | "AAAA",
) => Promise<string[]>;

const defaultDnsResolver: DnsResolver = async (hostname, recordType) => {
  try {
    return await Deno.resolveDns(hostname, recordType);
  } catch {
    return [];
  }
};

export async function validateUrlWithDns(
  rawUrl: string,
  resolveDns: DnsResolver = defaultDnsResolver,
): Promise<UrlValidationResult> {
  const syntax = validateUrlSyntax(rawUrl);
  if (!syntax.ok) return syntax;

  const hostname = syntax.url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const isIpLiteral = parseIPv4(hostname) !== null || hostname.includes(":");

  if (isIpLiteral) {
    return syntax;
  }

  const [aRecords, aaaaRecords] = await Promise.all([
    resolveDns(hostname, "A"),
    resolveDns(hostname, "AAAA"),
  ]);

  const resolvedIps = [...aRecords, ...aaaaRecords];
  if (resolvedIps.length === 0) {
    return { ok: false, error: `DNS resolution failed for ${hostname}.` };
  }

  for (const ip of resolvedIps) {
    if (isPrivateOrReservedIp(ip)) {
      return {
        ok: false,
        error: `Blocked destination: ${hostname} resolves to a private or reserved IP address.`,
      };
    }
  }

  return syntax;
}
