import { describe, expect, it } from 'vitest';
import {
  parseExpectedStatusCodes,
  validateMonitorUrl,
} from '@/lib/url-validation';

describe('validateMonitorUrl', () => {
  it('accepts valid public HTTP/HTTPS URLs', () => {
    const res = validateMonitorUrl('https://my-app.onrender.com/health');
    expect(res.valid).toBe(true);
    expect(res.normalizedUrl).toBe('https://my-app.onrender.com/health');

    const resPort = validateMonitorUrl('https://api.example.com:8443/ping');
    expect(resPort.valid).toBe(true);
  });

  it('rejects non-HTTP/HTTPS protocols', () => {
    expect(validateMonitorUrl('ftp://example.com').valid).toBe(false);
    expect(validateMonitorUrl('javascript:alert(1)').valid).toBe(false);
  });

  it('rejects localhost, internal domains, and private/metadata IPs', () => {
    expect(validateMonitorUrl('http://localhost:3000').valid).toBe(false);
    expect(validateMonitorUrl('http://127.0.0.1:8080').valid).toBe(false);
    expect(validateMonitorUrl('http://10.0.0.1/admin').valid).toBe(false);
    expect(validateMonitorUrl('http://172.16.0.10').valid).toBe(false);
    expect(validateMonitorUrl('http://192.168.1.1').valid).toBe(false);
    expect(validateMonitorUrl('http://169.254.169.254/latest/meta-data/').valid).toBe(false);
    expect(validateMonitorUrl('https://service.internal/health').valid).toBe(false);
  });

  it('rejects restricted ports and embedded credentials', () => {
    expect(validateMonitorUrl('https://example.com:22').valid).toBe(false);
    expect(validateMonitorUrl('https://user:pass@example.com').valid).toBe(false);
  });
});

describe('parseExpectedStatusCodes', () => {
  it('returns empty array for blank input', () => {
    expect(parseExpectedStatusCodes('')).toEqual({ valid: true, codes: [] });
  });

  it('parses valid comma-separated HTTP status codes', () => {
    expect(parseExpectedStatusCodes('200, 201, 204')).toEqual({
      valid: true,
      codes: [200, 201, 204],
    });
  });

  it('rejects invalid status codes', () => {
    expect(parseExpectedStatusCodes('200, abc').valid).toBe(false);
    expect(parseExpectedStatusCodes('999').valid).toBe(false);
  });
});
