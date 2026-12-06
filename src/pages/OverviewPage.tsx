import {
  Activity,
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  Gauge,
  Globe,
  PauseCircle,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { MonitorList } from '@/components/monitors/MonitorList';
import { formatResponseTime, formatUptime } from '@/lib/formatters';
import type { Monitor } from '@/types/database';

interface OverviewPageProps {
  monitors: Monitor[];
  loading: boolean;
  error: string | null;
  timezone?: string;
  checkingIds: Set<string>;
  summary: {
    total: number;
    up: number;
    down: number;
    paused: number;
    avgResponseMs: number | null;
    overallUptime: number | null;
  };
  onRefresh: () => void;
  onAddMonitor: () => void;
  onCheckNow: (monitor: Monitor) => void;
  onTogglePause: (monitor: Monitor) => void;
  onEdit: (monitor: Monitor) => void;
  onDelete: (monitor: Monitor) => void;
}

export function OverviewPage({
  monitors,
  loading,
  error,
  timezone,
  checkingIds,
  summary,
  onRefresh,
  onAddMonitor,
  onCheckNow,
  onTogglePause,
  onEdit,
  onDelete,
}: OverviewPageProps) {
  const statsCards = [
    {
      label: 'Total Monitors',
      value: summary.total.toString(),
      icon: Globe,
      accent: 'text-[#2BABC4]',
    },
    {
      label: 'Currently Up',
      value: summary.up.toString(),
      icon: ArrowUpCircle,
      accent: 'text-[#22C55E]',
    },
    {
      label: 'Currently Down',
      value: summary.down.toString(),
      icon: ArrowDownCircle,
      accent: summary.down > 0 ? 'text-[#EF4444]' : 'text-[#9AA7B2]',
    },
    {
      label: 'Paused Monitors',
      value: summary.paused.toString(),
      icon: PauseCircle,
      accent: 'text-[#9AA7B2]',
    },
    {
      label: 'Avg Response Time',
      value: formatResponseTime(summary.avgResponseMs),
      icon: Gauge,
      accent: 'text-[#2BABC4]',
    },
    {
      label: 'Overall Uptime (24h)',
      value: formatUptime(summary.overallUptime),
      icon: Activity,
      accent:
        summary.overallUptime === null
          ? 'text-[#9AA7B2]'
          : summary.overallUptime >= 99
            ? 'text-[#22C55E]'
            : summary.overallUptime >= 95
              ? 'text-[#F59E0B]'
              : 'text-[#EF4444]',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold text-[#F5F7FA]">Overview</h1>
          <p className="text-xs text-[#9AA7B2]">
            Real-time status of your deployed applications and keep-alive schedules.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onRefresh}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-[#EF4444]/30 bg-[#EF4444]/10 p-4 text-xs text-[#EF4444] flex items-center gap-2.5">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Failed to load monitors: {error}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
        {loading
          ? Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx} className="p-4 space-y-2">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-7 w-16" />
              </Card>
            ))
          : statsCards.map((card) => {
              const Icon = card.icon;
              return (
                <Card key={card.label} className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#9AA7B2]">
                      {card.label}
                    </span>
                    <Icon className={`h-4 w-4 shrink-0 ${card.accent}`} />
                  </div>
                  <p className="text-xl font-semibold tracking-tight text-[#F5F7FA] mt-2 font-mono">
                    {card.value}
                  </p>
                </Card>
              );
            })}
      </div>

      {/* Monitors Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#F5F7FA]">
            Active & Configured Monitors
          </h2>
          <span className="text-xs text-[#9AA7B2]">
            {monitors.length} total
          </span>
        </div>

        {loading ? (
          <Card className="p-5 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </Card>
        ) : monitors.length === 0 ? (
          <Card>
            <CardContent className="py-12 flex flex-col items-center text-center space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#2BABC4]/10 border border-[#2BABC4]/25 text-[#2BABC4]">
                <Globe className="h-6 w-6" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-semibold text-[#F5F7FA]">
                  No monitors configured yet
                </h3>
                <p className="text-xs text-[#9AA7B2]">
                  Add your first Render app or website URL to start automated background uptime checks every 2, 5, or 10 minutes.
                </p>
              </div>
              <Button onClick={onAddMonitor} size="sm" className="mt-2">
                <Plus className="h-4 w-4" />
                Add Your First Monitor
              </Button>
            </CardContent>
          </Card>
        ) : (
          <MonitorList
            monitors={monitors}
            timezone={timezone}
            checkingIds={checkingIds}
            onCheckNow={onCheckNow}
            onTogglePause={onTogglePause}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        )}
      </div>
    </div>
  );
}
