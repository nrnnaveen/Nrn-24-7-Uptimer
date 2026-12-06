import { Badge } from '@/components/ui/badge';
import type { MonitorStatus } from '@/types/database';

const STATUS_CONFIG: Record<
  MonitorStatus,
  { label: string; variant: 'success' | 'error' | 'warning' | 'muted'; dotClass: string }
> = {
  up: {
    label: 'Operational',
    variant: 'success',
    dotClass: 'bg-[#22C55E]',
  },
  down: {
    label: 'Down',
    variant: 'error',
    dotClass: 'bg-[#EF4444]',
  },
  pending: {
    label: 'Pending',
    variant: 'warning',
    dotClass: 'bg-[#F59E0B]',
  },
  paused: {
    label: 'Paused',
    variant: 'muted',
    dotClass: 'bg-[#9AA7B2]',
  },
};

export function StatusBadge({ status }: { status: MonitorStatus }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.pending;
  return (
    <Badge variant={cfg.variant}>
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dotClass}`} />
      {cfg.label}
    </Badge>
  );
}
