import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ExternalLink,
  Info,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/monitors/StatusBadge';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  calculateUptimePercentage,
  formatDateTime,
  formatRelativeTime,
  formatResponseTime,
  formatUptime,
} from '@/lib/formatters';
import type { Monitor, MonitorCheck, MonitorEvent } from '@/types/database';

type TimeRange = '24h' | '7d' | '30d';

interface MonitorDetailPageProps {
  monitors: Monitor[];
  timezone?: string;
  checkingIds: Set<string>;
  onCheckNow: (monitor: Monitor) => void;
  onTogglePause: (monitor: Monitor) => void;
  onEdit: (monitor: Monitor) => void;
  onDelete: (monitor: Monitor) => void;
}

export function MonitorDetailPage({
  monitors,
  timezone,
  checkingIds,
  onCheckNow,
  onTogglePause,
  onEdit,
  onDelete,
}: MonitorDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [range, setRange] = useState<TimeRange>('24h');
  const [checks, setChecks] = useState<MonitorCheck[]>([]);
  const [events, setEvents] = useState<MonitorEvent[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  const monitor = useMemo(
    () => monitors.find((m) => m.id === id) ?? null,
    [monitors, id],
  );

  const fetchDetails = useCallback(async () => {
    if (!id || !user) return;
    setLoadingData(true);

    const hours = range === '24h' ? 24 : range === '7d' ? 24 * 7 : 24 * 30;
    const sinceIso = new Date(Date.now() - hours * 3600 * 1000).toISOString();

    const [checksRes, eventsRes] = await Promise.all([
      supabase
        .from('monitor_checks')
        .select('*')
        .eq('monitor_id', id)
        .eq('user_id', user.id)
        .gte('checked_at', sinceIso)
        .order('checked_at', { ascending: true })
        .limit(1000),
      supabase
        .from('monitor_events')
        .select('*')
        .eq('monitor_id', id)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (!checksRes.error && checksRes.data) {
      setChecks(checksRes.data as MonitorCheck[]);
    }
    if (!eventsRes.error && eventsRes.data) {
      setEvents(eventsRes.data as MonitorEvent[]);
    }
    setLoadingData(false);
  }, [id, user, range]);

  useEffect(() => {
    fetchDetails();
  }, [fetchDetails, monitor?.last_checked_at]);

  const stats = useMemo(() => {
    const total = checks.length;
    const upCount = checks.filter((c) => c.status === 'up').length;
    const downCount = total - upCount;
    const uptimePct = calculateUptimePercentage(upCount, total);
    const avgLatency =
      total > 0
        ? Math.round(
            checks.reduce((sum, c) => sum + c.response_time_ms, 0) / total,
          )
        : null;
    return { total, upCount, downCount, uptimePct, avgLatency };
  }, [checks]);

  const responseSeries = useMemo(() => {
    return checks.map((c) => ({
      time: new Date(c.checked_at).toLocaleTimeString([], {
        month: range === '24h' ? undefined : 'short',
        day: range === '24h' ? undefined : 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
      responseMs: c.response_time_ms,
      status: c.status,
    }));
  }, [checks, range]);

  const bucketSeries = useMemo(() => {
    const map = new Map<
      string,
      { label: string; up: number; down: number; uptimePct: number }
    >();

    for (const c of checks) {
      const d = new Date(c.checked_at);
      const key =
        range === '24h'
          ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:00`
          : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;

      const entry = map.get(key) ?? { label: key, up: 0, down: 0, uptimePct: 100 };
      if (c.status === 'up') entry.up += 1;
      else entry.down += 1;
      const total = entry.up + entry.down;
      entry.uptimePct = Number(((entry.up / total) * 100).toFixed(1));
      map.set(key, entry);
    }

    return Array.from(map.values());
  }, [checks, range]);

  if (!monitor) {
    return (
      <Card className="p-8 text-center space-y-3">
        <p className="text-sm font-medium text-[#F5F7FA]">
          Monitor not found or still loading.
        </p>
        <Button variant="outline" size="sm" onClick={() => navigate('/monitors')}>
          <ArrowLeft className="h-4 w-4" />
          Back to Monitors
        </Button>
      </Card>
    );
  }

  const isChecking = checkingIds.has(monitor.id);

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <Link
            to="/monitors"
            className="inline-flex items-center gap-1.5 text-xs text-[#9AA7B2] hover:text-[#F5F7FA]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Monitors
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-xl font-semibold text-[#F5F7FA] truncate">
              {monitor.name}
            </h1>
            <StatusBadge status={monitor.status} />
          </div>
          <a
            href={monitor.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[#2BABC4] hover:underline break-all"
          >
            {monitor.url}
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={isChecking}
            onClick={() => onCheckNow(monitor)}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`} />
            {isChecking ? 'Checking...' : 'Check Now'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => onTogglePause(monitor)}
          >
            {monitor.is_active ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-[#22C55E]" />
                Resume
              </>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={() => onEdit(monitor)}>
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={() => onDelete(monitor)}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {/* Key Metadata Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Interval</p>
          <p className="text-base font-semibold font-mono mt-1">
            Every {monitor.interval_minutes}m
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Latest Response</p>
          <p className="text-base font-semibold font-mono mt-1">
            {formatResponseTime(monitor.last_response_time_ms)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Uptime ({range})</p>
          <p className="text-base font-semibold font-mono mt-1 text-[#22C55E]">
            {formatUptime(stats.uptimePct)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Last Success</p>
          <p className="text-xs font-medium mt-1.5">
            {formatRelativeTime(monitor.last_success_at)}
          </p>
          <p className="text-[10px] text-[#9AA7B2] mt-0.5">
            {formatDateTime(monitor.last_success_at, timezone)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Last Failure</p>
          <p className="text-xs font-medium mt-1.5">
            {formatRelativeTime(monitor.last_failure_at)}
          </p>
          <p className="text-[10px] text-[#9AA7B2] mt-0.5">
            {formatDateTime(monitor.last_failure_at, timezone)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Next Scheduled</p>
          <p className="text-xs font-medium mt-1.5">
            {monitor.is_active
              ? formatRelativeTime(monitor.next_check_at)
              : 'Paused'}
          </p>
          <p className="text-[10px] text-[#9AA7B2] mt-0.5">
            {monitor.is_active
              ? formatDateTime(monitor.next_check_at, timezone)
              : '—'}
          </p>
        </Card>
      </div>

      {/* Time Range Filter + Uptime Methodology */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          {(
            [
              { value: '24h', label: 'Last 24 hours' },
              { value: '7d', label: 'Last 7 days' },
              { value: '30d', label: 'Last 30 days' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRange(opt.value)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                range === opt.value
                  ? 'border-[#2BABC4] bg-[#2BABC4]/15 text-[#2BABC4]'
                  : 'border-[#26323F] bg-[#171E26] text-[#9AA7B2] hover:text-[#F5F7FA]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[#9AA7B2]">
          <Info className="h-3.5 w-3.5 text-[#2BABC4] shrink-0" />
          <span>
            {stats.total === 0
              ? 'No monitoring checks recorded in this period yet (distinct from 0% downtime).'
              : `Uptime = ${stats.upCount} successful / ${stats.total} recorded checks (${stats.downCount} failed).`}
          </span>
        </div>
      </div>

      {/* Charts */}
      {loadingData ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5">
            <Skeleton className="h-60 w-full" />
          </Card>
          <Card className="p-5">
            <Skeleton className="h-60 w-full" />
          </Card>
        </div>
      ) : checks.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-[#F5F7FA]">
            No check data recorded for this period
          </p>
          <p className="text-xs text-[#9AA7B2] mt-1">
            Click &quot;Check Now&quot; or wait for the next scheduled check to populate response time and uptime charts.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Response Time Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Response Time (ms)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={responseSeries}>
                    <defs>
                      <linearGradient id="respGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2BABC4" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#2BABC4" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26323F" />
                    <XAxis
                      dataKey="time"
                      stroke="#9AA7B2"
                      fontSize={11}
                      tickLine={false}
                      minTickGap={24}
                    />
                    <YAxis
                      stroke="#9AA7B2"
                      fontSize={11}
                      tickLine={false}
                      unit=" ms"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#171E26',
                        borderColor: '#26323F',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F5F7FA',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="responseMs"
                      name="Response Time"
                      stroke="#2BABC4"
                      strokeWidth={2}
                      fill="url(#respGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Successful vs Failed Checks */}
          <Card>
            <CardHeader>
              <CardTitle>Successful vs Failed Checks</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={bucketSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26323F" />
                    <XAxis
                      dataKey="label"
                      stroke="#9AA7B2"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis stroke="#9AA7B2" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#171E26',
                        borderColor: '#26323F',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F5F7FA',
                      }}
                    />
                    <Bar dataKey="up" name="Up" stackId="a" fill="#22C55E" />
                    <Bar dataKey="down" name="Down" stackId="a" fill="#EF4444" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* Uptime Percentage Over Period */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Uptime Percentage Over Selected Period</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={bucketSeries}>
                    <defs>
                      <linearGradient id="uptimeGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#22C55E" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#22C55E" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26323F" />
                    <XAxis
                      dataKey="label"
                      stroke="#9AA7B2"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis
                      domain={[0, 100]}
                      stroke="#9AA7B2"
                      fontSize={11}
                      tickLine={false}
                      unit="%"
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#171E26',
                        borderColor: '#26323F',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#F5F7FA',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="uptimePct"
                      name="Uptime %"
                      stroke="#22C55E"
                      strokeWidth={2}
                      fill="url(#uptimeGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Recent Events & Recent Checks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Recent Monitoring Events</CardTitle>
          </CardHeader>
          <CardContent>
            {events.length === 0 ? (
              <p className="text-xs text-[#9AA7B2]">No events recorded yet.</p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-lg border border-[#26323F] bg-[#101820] p-3 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <Badge
                        variant={
                          ev.event_type === 'down'
                            ? 'error'
                            : ev.event_type === 'up' || ev.event_type === 'recovered'
                              ? 'success'
                              : 'accent'
                        }
                      >
                        {ev.event_type}
                      </Badge>
                      <p className="text-xs text-[#F5F7FA]">{ev.description}</p>
                    </div>
                    <span className="text-[11px] text-[#9AA7B2] whitespace-nowrap">
                      {formatRelativeTime(ev.created_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Checks</CardTitle>
          </CardHeader>
          <CardContent>
            {checks.length === 0 ? (
              <p className="text-xs text-[#9AA7B2]">No checks recorded yet.</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {[...checks]
                  .reverse()
                  .slice(0, 20)
                  .map((c) => (
                    <div
                      key={c.id}
                      className="rounded-lg border border-[#26323F] bg-[#101820] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant={c.status === 'up' ? 'success' : 'error'}>
                          {c.status.toUpperCase()}
                        </Badge>
                        <span className="font-mono text-[#9AA7B2]">
                          {c.http_status_code ?? 'ERR'}
                        </span>
                        {c.error_message && (
                          <span className="text-[#EF4444] truncate">
                            {c.error_message}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono text-[#F5F7FA]">
                          {formatResponseTime(c.response_time_ms)}
                        </span>
                        <span className="text-[#9AA7B2]">
                          {formatRelativeTime(c.checked_at)}
                        </span>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
