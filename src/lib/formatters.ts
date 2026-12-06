export function getLocalTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatDateTime(
  isoString: string | null | undefined,
  timezone?: string,
): string {
  if (!isoString) return 'Never';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return 'Invalid date';

  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timezone || undefined,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

export function formatRelativeTime(
  isoString: string | null | undefined,
  nowMs: number = Date.now(),
): string {
  if (!isoString) return 'Never';
  const targetMs = new Date(isoString).getTime();
  if (Number.isNaN(targetMs)) return 'Unknown';

  const diffSec = Math.round((targetMs - nowMs) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 10) return diffSec >= 0 ? 'due now' : 'just now';
  if (absSec < 60) return diffSec >= 0 ? `in ${absSec}s` : `${absSec}s ago`;

  const absMin = Math.round(absSec / 60);
  if (absMin < 60) return diffSec >= 0 ? `in ${absMin}m` : `${absMin}m ago`;

  const absHr = Math.round(absMin / 60);
  if (absHr < 24) return diffSec >= 0 ? `in ${absHr}h` : `${absHr}h ago`;

  const absDay = Math.round(absHr / 24);
  return diffSec >= 0 ? `in ${absDay}d` : `${absDay}d ago`;
}

export function formatResponseTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined) return '—';
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

/**
 * Calculates uptime percentage from recorded checks.
 * Returns null when there are zero recorded checks so UI can distinguish
 * "No data recorded" from 0.00% confirmed downtime.
 */
export function calculateUptimePercentage(
  upCount: number,
  totalCount: number,
): number | null {
  if (totalCount <= 0) return null;
  return Number(((upCount / totalCount) * 100).toFixed(2));
}

export function formatUptime(percentage: number | null): string {
  if (percentage === null) return 'No data';
  return `${percentage.toFixed(2)}%`;
}
