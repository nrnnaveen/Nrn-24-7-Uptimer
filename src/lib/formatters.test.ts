import { describe, expect, it } from 'vitest';
import {
  calculateUptimePercentage,
  formatRelativeTime,
  formatResponseTime,
  formatUptime,
} from '@/lib/formatters';

describe('formatters', () => {
  it('distinguishes no recorded checks from 0% confirmed downtime', () => {
    expect(calculateUptimePercentage(0, 0)).toBeNull();
    expect(formatUptime(null)).toBe('No data');

    expect(calculateUptimePercentage(0, 10)).toBe(0);
    expect(formatUptime(0)).toBe('0.00%');

    expect(calculateUptimePercentage(99, 100)).toBe(99);
    expect(formatUptime(99)).toBe('99.00%');
  });

  it('formats response times cleanly', () => {
    expect(formatResponseTime(null)).toBe('—');
    expect(formatResponseTime(142)).toBe('142 ms');
    expect(formatResponseTime(1250)).toBe('1.25 s');
  });

  it('formats relative past and future timestamps', () => {
    const now = 1_700_000_000_000;
    const twoMinAgo = new Date(now - 120_000).toISOString();
    const fiveMinLater = new Date(now + 300_000).toISOString();

    expect(formatRelativeTime(twoMinAgo, now)).toBe('2m ago');
    expect(formatRelativeTime(fiveMinLater, now)).toBe('in 5m');
  });
});
