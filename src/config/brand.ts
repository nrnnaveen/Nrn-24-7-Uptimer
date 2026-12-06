export const BRAND = {
  name: 'Nrn 24/7 Uptime',
  tagline: 'Reliable Uptime & Keep-Alive Monitoring',
  description:
    'Keep your deployed web applications awake, responsive, and continuously monitored.',
  colors: {
    background: '#101820',
    surface: '#171E26',
    surfaceElevated: '#1D2630',
    border: '#26323F',
    accent: '#2BABC4',
    accentHover: '#2395AB',
    textPrimary: '#F5F7FA',
    textSecondary: '#9AA7B2',
    success: '#22C55E',
    error: '#EF4444',
    warning: '#F59E0B',
  },
  monitoring: {
    intervals: [
      { value: 2 as const, label: 'Every 2 minutes', shortLabel: '2m' },
      { value: 5 as const, label: 'Every 5 minutes', shortLabel: '5m' },
      { value: 10 as const, label: 'Every 10 minutes', shortLabel: '10m' },
    ],
    defaultIntervalMinutes: 5 as const,
    requestTimeoutMs: 15000,
    maxMonitorsPerUser: 25,
    manualCheckCooldownSeconds: 15,
  },
} as const;

export type IntervalOption = (typeof BRAND.monitoring.intervals)[number]['value'];
