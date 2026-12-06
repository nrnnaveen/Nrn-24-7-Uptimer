import { useMemo, useState } from 'react';
import { Globe, Plus, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { MonitorList } from '@/components/monitors/MonitorList';
import type { Monitor, MonitorStatus } from '@/types/database';

interface MonitorsPageProps {
  monitors: Monitor[];
  loading: boolean;
  timezone?: string;
  checkingIds: Set<string>;
  onAddMonitor: () => void;
  onCheckNow: (monitor: Monitor) => void;
  onTogglePause: (monitor: Monitor) => void;
  onEdit: (monitor: Monitor) => void;
  onDelete: (monitor: Monitor) => void;
}

export function MonitorsPage({
  monitors,
  loading,
  timezone,
  checkingIds,
  onAddMonitor,
  onCheckNow,
  onTogglePause,
  onEdit,
  onDelete,
}: MonitorsPageProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | MonitorStatus>('all');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monitors.filter((m) => {
      if (statusFilter !== 'all' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) || m.url.toLowerCase().includes(q)
      );
    });
  }, [monitors, search, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[#F5F7FA]">My Monitors</h1>
          <p className="text-xs text-[#9AA7B2]">
            Manage endpoints, intervals, and manual checks.
          </p>
        </div>
        <Button size="sm" onClick={onAddMonitor}>
          <Plus className="h-4 w-4" />
          Add Monitor
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#9AA7B2] absolute left-3 top-2.5" />
          <Input
            placeholder="Search by name or URL..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {(['all', 'up', 'down', 'pending', 'paused'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === s
                  ? 'border-[#2BABC4] bg-[#2BABC4]/15 text-[#2BABC4]'
                  : 'border-[#26323F] bg-[#171E26] text-[#9AA7B2] hover:text-[#F5F7FA]'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <Card className="p-5 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <Globe className="h-8 w-8 text-[#9AA7B2] mx-auto" />
            <p className="text-sm font-medium text-[#F5F7FA]">
              No matching monitors found
            </p>
            <p className="text-xs text-[#9AA7B2]">
              {monitors.length === 0
                ? 'Create your first monitor to begin tracking uptime.'
                : 'Try adjusting your search query or status filter.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <MonitorList
          monitors={filtered}
          timezone={timezone}
          checkingIds={checkingIds}
          onCheckNow={onCheckNow}
          onTogglePause={onTogglePause}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
