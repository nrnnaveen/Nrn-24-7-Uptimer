import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import {
  calculateUptimePercentage,
  formatResponseTime,
  formatUptime,
} from '@/lib/formatters';
import type { Monitor, MonitorCheck } from '@/types/database';

type Range = '24h' | '7d' | '30d';

export function AnalyticsPage({ monitors }: { monitors: Monitor[] }) {
  const { user } = useAuth();
  const [range, setRange] = useState<Range>('7d');
  const [checks, setChecks] = useState<MonitorCheck[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const hours = range === '24h' ? 24 : range === '7d' ? 168 : 720;
    const sinceIso = new Date(Date.now() - hours * 3600 * 1000).toISOString();

    const { data, error } = await supabase
      .from('monitor_checks')
      .select('monitor_id, status, response_time_ms, checked_at')
      .eq('user_id', user.id)
      .gte('checked_at', sinceIso)
      .order('checked_at', { ascending: true })
      .limit(2000);

    if (!error && data) {
      setChecks(data as MonitorCheck[]);
    }
    setLoading(false);
  }, [user, range]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const aggregates = useMemo(() => {
    const total = checks.length;
    const up = checks.filter((c) => c.status === 'up').length;
    const down = total - up;
    const uptimePct = calculateUptimePercentage(up, total);
    const avgMs =
      total > 0
        ? Math.round(
            checks.reduce((acc, c) => acc + c.response_time_ms, 0) / total,
          )
        : null;
    return { total, up, down, uptimePct, avgMs };
  }, [checks]);

  const perMonitorData = useMemo(() => {
    const byId = new Map<
      string,
      { up: number; total: number; latencySum: number }
    >();
    for (const c of checks) {
      const curr = byId.get(c.monitor_id) ?? { up: 0, total: 0, latencySum: 0 };
      curr.total += 1;
      if (c.status === 'up') curr.up += 1;
      curr.latencySum += c.response_time_ms;
      byId.set(c.monitor_id, curr);
    }

    return monitors
      .map((m) => {
        const s = byId.get(m.id);
        if (!s || s.total === 0) return null;
        return {
          name: m.name.length > 18 ? `${m.name.slice(0, 16)}…` : m.name,
          uptime: Number(((s.up / s.total) * 100).toFixed(2)),
          avgMs: Math.round(s.latencySum / s.total),
          checks: s.total,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [checks, monitors]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[#F5F7FA]">Analytics</h1>
          <p className="text-xs text-[#9AA7B2]">
            Cross-monitor reliability, latency comparison, and check volume.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {(['24h', '7d', '30d'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                range === r
                  ? 'border-[#2BABC4] bg-[#2BABC4]/15 text-[#2BABC4]'
                  : 'border-[#26323F] bg-[#171E26] text-[#9AA7B2] hover:text-[#F5F7FA]'
              }`}
            >
              {r === '24h' ? '24 Hours' : r === '7d' ? '7 Days' : '30 Days'}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Total Checks ({range})</p>
          <p className="text-xl font-semibold font-mono mt-1.5">
            {aggregates.total}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Overall Uptime</p>
          <p className="text-xl font-semibold font-mono mt-1.5 text-[#22C55E]">
            {formatUptime(aggregates.uptimePct)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Failed Checks</p>
          <p
            className={`text-xl font-semibold font-mono mt-1.5 ${
              aggregates.down > 0 ? 'text-[#EF4444]' : 'text-[#F5F7FA]'
            }`}
          >
            {aggregates.down}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-[11px] text-[#9AA7B2]">Average Latency</p>
          <p className="text-xl font-semibold font-mono mt-1.5 text-[#2BABC4]">
            {formatResponseTime(aggregates.avgMs)}
          </p>
        </Card>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card className="p-5">
            <Skeleton className="h-64 w-full" />
          </Card>
          <Card className="p-5">
            <Skeleton className="h-64 w-full" />
          </Card>
        </div>
      ) : perMonitorData.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center space-y-2">
            <BarChart3 className="h-8 w-8 text-[#9AA7B2] mx-auto" />
            <p className="text-sm font-medium text-[#F5F7FA]">
              No analytics data available yet
            </p>
            <p className="text-xs text-[#9AA7B2]">
              Once your monitors complete scheduled or manual checks, comparative charts will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Uptime Percentage by Monitor</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={perMonitorData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26323F" />
                    <XAxis
                      dataKey="name"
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
                    <Bar
                      dataKey="uptime"
                      name="Uptime %"
                      fill="#22C55E"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Average Response Time by Monitor (ms)</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={perMonitorData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#26323F" />
                    <XAxis
                      dataKey="name"
                      stroke="#9AA7B2"
                      fontSize={11}
                      tickLine={false}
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
                    <Bar
                      dataKey="avgMs"
                      name="Avg Response (ms)"
                      fill="#2BABC4"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
