import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime, formatResponseTime } from '@/lib/formatters';
import type { Monitor, MonitorCheck } from '@/types/database';

const PAGE_SIZE = 20;

interface HistoryPageProps {
  monitors: Monitor[];
  timezone?: string;
}

export function HistoryPage({ monitors, timezone }: HistoryPageProps) {
  const { user } = useAuth();
  const [checks, setChecks] = useState<MonitorCheck[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [statusFilter, setStatusFilter] = useState<'all' | 'up' | 'down'>('all');
  const [monitorFilter, setMonitorFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<'24h' | '7d' | '30d' | 'all'>('7d');
  const [loading, setLoading] = useState(true);

  const fetchHistory = useCallback(async () => {
    if (!user) return;
    setLoading(true);

    let query = supabase
      .from('monitor_checks')
      .select('*, monitors(name, url)', { count: 'exact' })
      .eq('user_id', user.id)
      .order('checked_at', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);

    if (statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }
    if (monitorFilter !== 'all') {
      query = query.eq('monitor_id', monitorFilter);
    }
    if (dateRange !== 'all') {
      const hours = dateRange === '24h' ? 24 : dateRange === '7d' ? 168 : 720;
      const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
      query = query.gte('checked_at', since);
    }

    const { data, count, error } = await query;
    if (!error) {
      setChecks((data ?? []) as MonitorCheck[]);
      setTotalCount(count ?? 0);
    }
    setLoading(false);
  }, [user, page, statusFilter, monitorFilter, dateRange]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-[#F5F7FA]">
          Monitoring History
        </h1>
        <p className="text-xs text-[#9AA7B2]">
          Every recorded HTTP check attempt across your monitors.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              { value: 'all', label: 'All Checks' },
              { value: 'up', label: 'Successful' },
              { value: 'down', label: 'Failed' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setStatusFilter(opt.value);
                setPage(0);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                statusFilter === opt.value
                  ? 'border-[#2BABC4] bg-[#2BABC4]/15 text-[#2BABC4]'
                  : 'border-[#26323F] bg-[#171E26] text-[#9AA7B2] hover:text-[#F5F7FA]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <select
          value={monitorFilter}
          onChange={(e) => {
            setMonitorFilter(e.target.value);
            setPage(0);
          }}
          className="h-8 rounded-lg border border-[#26323F] bg-[#171E26] px-2.5 text-xs text-[#F5F7FA] focus:outline-none focus:ring-2 focus:ring-[#2BABC4]/50"
          aria-label="Filter by monitor"
        >
          <option value="all">All Monitors</option>
          {monitors.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>

        <select
          value={dateRange}
          onChange={(e) => {
            setDateRange(e.target.value as '24h' | '7d' | '30d' | 'all');
            setPage(0);
          }}
          className="h-8 rounded-lg border border-[#26323F] bg-[#171E26] px-2.5 text-xs text-[#F5F7FA] focus:outline-none focus:ring-2 focus:ring-[#2BABC4]/50"
          aria-label="Filter by date range"
        >
          <option value="24h">Last 24 hours</option>
          <option value="7d">Last 7 days</option>
          <option value="30d">Last 30 days</option>
          <option value="all">All time</option>
        </select>
      </div>

      {loading ? (
        <Card className="p-5 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : checks.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <History className="h-8 w-8 text-[#9AA7B2] mx-auto" />
            <p className="text-sm font-medium text-[#F5F7FA]">
              No monitoring history found
            </p>
            <p className="text-xs text-[#9AA7B2]">
              No check records match the selected filters.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#26323F] text-[11px] font-semibold uppercase tracking-wider text-[#9AA7B2] bg-[#141B22]">
                    <th className="py-3 px-4">Website</th>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">HTTP</th>
                    <th className="py-3 px-4">Response Time</th>
                    <th className="py-3 px-4">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26323F]/70 text-xs">
                  {checks.map((c) => (
                    <tr key={c.id} className="hover:bg-[#1D2630]/40">
                      <td className="py-3 px-4 font-medium text-[#F5F7FA]">
                        {c.monitors?.name ?? c.requested_url}
                        {c.is_manual && (
                          <span className="ml-2 text-[10px] rounded bg-[#2BABC4]/15 text-[#2BABC4] px-1.5 py-0.5">
                            Manual
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-[#9AA7B2] whitespace-nowrap">
                        {formatDateTime(c.checked_at, timezone)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge variant={c.status === 'up' ? 'success' : 'error'}>
                          {c.status.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#9AA7B2]">
                        {c.http_status_code ?? '—'}
                      </td>
                      <td className="py-3 px-4 font-mono text-[#F5F7FA]">
                        {formatResponseTime(c.response_time_ms)}
                      </td>
                      <td className="py-3 px-4 text-[#EF4444] max-w-xs truncate">
                        {c.error_message ?? (
                          <span className="text-[#9AA7B2]">OK</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards */}
          <div className="grid gap-2.5 md:hidden">
            {checks.map((c) => (
              <Card key={c.id} className="p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[#F5F7FA] truncate">
                    {c.monitors?.name ?? c.requested_url}
                  </span>
                  <Badge variant={c.status === 'up' ? 'success' : 'error'}>
                    {c.status.toUpperCase()}
                  </Badge>
                </div>
                <div className="flex items-center justify-between text-[#9AA7B2]">
                  <span>{formatDateTime(c.checked_at, timezone)}</span>
                  <span className="font-mono text-[#F5F7FA]">
                    {c.http_status_code ?? 'ERR'} ·{' '}
                    {formatResponseTime(c.response_time_ms)}
                  </span>
                </div>
                {c.error_message && (
                  <p className="text-[#EF4444] text-[11px] break-words">
                    {c.error_message}
                  </p>
                )}
              </Card>
            ))}
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-[#9AA7B2]">
            <span>
              Showing {page * PAGE_SIZE + 1}–
              {Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </Button>
              <span>
                Page {page + 1} of {totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
