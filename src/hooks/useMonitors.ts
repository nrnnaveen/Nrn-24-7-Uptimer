import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import type { Monitor, MonitorFormInput } from '@/types/database';
import { calculateUptimePercentage } from '@/lib/formatters';
import { validateMonitorUrl } from '@/lib/url-validation';

interface UptimeStats {
  totalChecks24h: number;
  upChecks24h: number;
}

export function useMonitors() {
  const { user, profile } = useAuth();
  const [monitors, setMonitors] = useState<Monitor[]>([]);
  const [uptimeStats, setUptimeStats] = useState<UptimeStats>({
    totalChecks24h: 0,
    upChecks24h: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [checkingIds, setCheckingIds] = useState<Set<string>>(new Set());

  const fetchMonitors = useCallback(
    async (silent = false) => {
      if (!user || !isSupabaseConfigured) {
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      setError(null);

      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

      const [monitorsRes, checksRes] = await Promise.all([
        supabase
          .from('monitors')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('monitor_checks')
          .select('status')
          .eq('user_id', user.id)
          .gte('checked_at', since24h),
      ]);

      if (monitorsRes.error) {
        setError(monitorsRes.error.message);
      } else {
        setMonitors((monitorsRes.data ?? []) as Monitor[]);
      }

      if (!checksRes.error && checksRes.data) {
        const total = checksRes.data.length;
        const up = checksRes.data.filter((c) => c.status === 'up').length;
        setUptimeStats({ totalChecks24h: total, upChecks24h: up });
      }

      setLoading(false);
    },
    [user],
  );

  useEffect(() => {
    fetchMonitors(false);
  }, [fetchMonitors]);

  // UI auto-refresh from database (does not run monitoring checks in browser)
  useEffect(() => {
    const refreshSec = profile?.auto_refresh_seconds ?? 30;
    if (!refreshSec || !user) return;

    const timer = window.setInterval(() => {
      fetchMonitors(true);
    }, refreshSec * 1000);

    return () => window.clearInterval(timer);
  }, [fetchMonitors, profile?.auto_refresh_seconds, user]);

  const createMonitor = async (input: MonitorFormInput) => {
    if (!user) return { error: 'Not authenticated' };
    const urlCheck = validateMonitorUrl(input.url);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      return { error: urlCheck.error ?? 'Invalid URL' };
    }

    const now = new Date().toISOString();
    const { data, error: insertError } = await supabase
      .from('monitors')
      .insert({
        user_id: user.id,
        name: input.name.trim(),
        url: urlCheck.normalizedUrl,
        description: input.description?.trim() || null,
        interval_minutes: input.interval_minutes,
        expected_status_codes: input.expected_status_codes,
        is_active: input.is_active,
        status: input.is_active ? 'pending' : 'paused',
        next_check_at: now,
      })
      .select('*')
      .single();

    if (insertError) return { error: insertError.message };
    await fetchMonitors(true);
    return { error: null, monitor: data as Monitor };
  };

  const updateMonitor = async (id: string, input: MonitorFormInput) => {
    if (!user) return { error: 'Not authenticated' };
    const urlCheck = validateMonitorUrl(input.url);
    if (!urlCheck.valid || !urlCheck.normalizedUrl) {
      return { error: urlCheck.error ?? 'Invalid URL' };
    }

    const existing = monitors.find((m) => m.id === id);
    const intervalChanged = existing && existing.interval_minutes !== input.interval_minutes;
    const resumed = existing && !existing.is_active && input.is_active;

    const updates: Record<string, unknown> = {
      name: input.name.trim(),
      url: urlCheck.normalizedUrl,
      description: input.description?.trim() || null,
      interval_minutes: input.interval_minutes,
      expected_status_codes: input.expected_status_codes,
      is_active: input.is_active,
    };

    if (!input.is_active) {
      updates.status = 'paused';
    } else if (resumed) {
      updates.status = 'pending';
      updates.next_check_at = new Date().toISOString();
    } else if (intervalChanged) {
      updates.next_check_at = new Date(
        Date.now() + input.interval_minutes * 60 * 1000,
      ).toISOString();
    }

    const { error: updateError } = await supabase
      .from('monitors')
      .update(updates)
      .eq('id', id)
      .eq('user_id', user.id);

    if (updateError) return { error: updateError.message };
    await fetchMonitors(true);
    return { error: null };
  };

  const togglePause = async (monitor: Monitor) => {
    if (!user) return { error: 'Not authenticated' };
    const nextActive = !monitor.is_active;
    const updates = nextActive
      ? {
          is_active: true,
          status: 'pending',
          next_check_at: new Date().toISOString(),
        }
      : {
          is_active: false,
          status: 'paused',
        };

    const { error: updateError } = await supabase
      .from('monitors')
      .update(updates)
      .eq('id', monitor.id)
      .eq('user_id', user.id);

    if (updateError) return { error: updateError.message };
    await fetchMonitors(true);
    return { error: null };
  };

  const deleteMonitor = async (id: string) => {
    if (!user) return { error: 'Not authenticated' };
    const { error: delError } = await supabase
      .from('monitors')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (delError) return { error: delError.message };
    setMonitors((prev) => prev.filter((m) => m.id !== id));
    return { error: null };
  };

  const triggerManualCheck = async (monitorId: string) => {
    setCheckingIds((prev) => new Set(prev).add(monitorId));
    try {
      const { data, error: fnError } = await supabase.functions.invoke(
        'check-monitor',
        {
          body: { monitorId },
        },
      );

      if (fnError) {
        return { error: fnError.message || 'Failed to run manual check' };
      }
      if (data?.error) {
        return { error: data.error as string };
      }

      await fetchMonitors(true);
      return { error: null, result: data };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Manual check failed',
      };
    } finally {
      setCheckingIds((prev) => {
        const next = new Set(prev);
        next.delete(monitorId);
        return next;
      });
    }
  };

  const summary = useMemo(() => {
    const total = monitors.length;
    const up = monitors.filter((m) => m.status === 'up').length;
    const down = monitors.filter((m) => m.status === 'down').length;
    const paused = monitors.filter((m) => m.status === 'paused' || !m.is_active).length;

    const responseTimes = monitors
      .map((m) => m.last_response_time_ms)
      .filter((v): v is number => v !== null && v !== undefined);
    const avgResponseMs =
      responseTimes.length > 0
        ? Math.round(
            responseTimes.reduce((acc, v) => acc + v, 0) / responseTimes.length,
          )
        : null;

    const overallUptime = calculateUptimePercentage(
      uptimeStats.upChecks24h,
      uptimeStats.totalChecks24h,
    );

    return {
      total,
      up,
      down,
      paused,
      avgResponseMs,
      overallUptime,
    };
  }, [monitors, uptimeStats]);

  return {
    monitors,
    loading,
    error,
    checkingIds,
    summary,
    refresh: () => fetchMonitors(false),
    createMonitor,
    updateMonitor,
    togglePause,
    deleteMonitor,
    triggerManualCheck,
  };
}
