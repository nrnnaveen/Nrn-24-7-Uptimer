const ALLOWED_PROTOCOLS = new Set(['http:', 'https:']);
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata.google.internal',
  'metadata',
  '169.254.169.254',
]);

const BLOCKED_SUFFIXES = [
  '.localhost',
  '.local',
  '.internal',
  '.localdomain',
  '.arpa',
];

function isPrivateIPv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d{1,3}$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;

  const [a, b] = nums;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 192 && b === 0) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}

export function validateMonitorUrl(rawUrl: string): {
  valid: boolean;
  normalizedUrl?: string;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Website URL is required.' };
  }
  if (trimmed.length > 2048) {
    return { valid: false, error: 'URL must be 2048 characters or fewer.' };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      valid: false,
      error: 'Enter a valid URL starting with https:// or http://',
    };
  }

  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) {
    return { valid: false, error: 'Only HTTP and HTTPS URLs are supported.' };
  }

  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'URLs with embedded credentials are not allowed.',
    };
  }

  if (!ALLOWED_PORTS.has(parsed.port)) {
    return {
      valid: false,
      error: `Port ${parsed.port} is restricted. Use standard web ports (80, 443, 8080, 8443).`,
    };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, '');
  if (!host || !host.includes('.')) {
    if (BLOCKED_HOSTNAMES.has(host)) {
      return {
        valid: false,
        error: 'Localhost and internal hostnames cannot be monitored.',
      };
    }
    return {
      valid: false,
      error: 'Enter a publicly accessible domain name (e.g. https://app.onrender.com).',
    };
  }

  if (
    BLOCKED_HOSTNAMES.has(host) ||
    BLOCKED_SUFFIXES.some((s) => host.endsWith(s))
  ) {
    return {
      valid: false,
      error: 'Internal or local domains are not allowed.',
    };
  }

  const bareHost = host.replace(/^\[|\]$/g, '');
  if (isPrivateIPv4(bareHost) || bareHost === '::1' || bareHost.startsWith('fe80:') || bareHost.startsWith('fc') || bareHost.startsWith('fd')) {
    return {
      valid: false,
      error: 'Private, loopback, or reserved IP addresses are not allowed.',
    };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

export function parseExpectedStatusCodes(input: string): {
  valid: boolean;
  codes: number[];
  error?: string;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: true, codes: [] };
  }

  const parts = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  const codes: number[] = [];

  for (const part of parts) {
    if (!/^\d{3}$/.test(part)) {
      return {
        valid: false,
        codes: [],
        error: `Invalid HTTP status code "${part}". Use 3-digit codes like 200, 201, 204.`,
      };
    }
    const num = Number(part);
    if (num < 100 || num > 599) {
      return {
        valid: false,
        codes: [],
        error: `Status code ${num} must be between 100 and 599.`,
      };
    }
    if (!codes.includes(num)) codes.push(num);
  }

  return { valid: true, codes };
}
