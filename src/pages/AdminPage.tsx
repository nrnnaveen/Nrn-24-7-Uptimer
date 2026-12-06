import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatDateTime } from '@/lib/formatters';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import type { AdminUserRow } from '@/types/database';

export function AdminPage() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [quotaDrafts, setQuotaDrafts] = useState<Record<string, number>>({});
  const [savingId, setSavingId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.rpc('admin_list_users');
    if (error) {
      toast.error(error.message);
    } else if (data) {
      const rows = (data as AdminUserRow[]).map((r) => ({
        ...r,
        monitor_count: Number(r.monitor_count ?? 0),
      }));
      setUsers(rows);
      const drafts: Record<string, number> = {};
      for (const r of rows) {
        drafts[r.id] = r.max_monitors;
      }
      setQuotaDrafts(drafts);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (profile?.is_admin) {
      loadUsers();
    } else {
      setLoading(false);
    }
  }, [profile?.is_admin, loadUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) => u.email.toLowerCase().includes(q));
  }, [users, search]);

  const stats = useMemo(() => {
    const totalUsers = users.length;
    const restricted = users.filter((u) => u.is_blocked).length;
    const active = totalUsers - restricted;
    const totalMonitors = users.reduce((sum, u) => sum + u.monitor_count, 0);
    return { totalUsers, active, restricted, totalMonitors };
  }, [users]);

  const handleSaveQuota = async (target: AdminUserRow) => {
    const nextQuota = quotaDrafts[target.id] ?? target.max_monitors;
    if (Number.isNaN(nextQuota) || nextQuota < 0 || nextQuota > 100) {
      toast.error('Monitor limit must be between 0 and 100.');
      return;
    }

    setSavingId(target.id);
    const { error } = await supabase.rpc('admin_update_user', {
      p_target_user_id: target.id,
      p_is_blocked: target.is_blocked,
      p_max_monitors: nextQuota,
    });
    setSavingId(null);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(`Updated ${target.email} limit to ${nextQuota} monitors.`);
    await loadUsers();
  };

  const handleToggleRestrict = async (target: AdminUserRow) => {
    const nextBlocked = !target.is_blocked;
    setSavingId(target.id);
    const { error } = await supabase.rpc('admin_update_user', {
      p_target_user_id: target.id,
      p_is_blocked: nextBlocked,
      p_max_monitors: quotaDrafts[target.id] ?? target.max_monitors,
    });
    setSavingId(null);

    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success(
      nextBlocked
        ? `Restricted ${target.email} and paused their active monitors.`
        : `Unblocked ${target.email}.`,
    );
    await loadUsers();
  };

  if (!profile?.is_admin) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-medium text-[#EF4444]">
          Admin access required.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Shield className="h-5 w-5 text-[#2BABC4]" />
          <div>
            <h1 className="text-lg font-semibold text-[#F5F7FA]">Admin Hub</h1>
            <p className="text-xs text-[#9AA7B2]">
              Manage registered users, monitor quotas, and account restrictions.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadUsers}
          disabled={loading}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="p-3.5">
          <span className="text-[11px] font-medium text-[#9AA7B2] block">
            Total Users
          </span>
          <p className="text-lg font-semibold font-mono mt-1">
            {stats.totalUsers}
          </p>
        </Card>
        <Card className="p-3.5">
          <span className="text-[11px] font-medium text-[#9AA7B2] block">
            Active Users
          </span>
          <p className="text-lg font-semibold font-mono mt-1 text-[#22C55E]">
            {stats.active}
          </p>
        </Card>
        <Card className="p-3.5">
          <span className="text-[11px] font-medium text-[#9AA7B2] block">
            Restricted Users
          </span>
          <p
            className={`text-lg font-semibold font-mono mt-1 ${
              stats.restricted > 0 ? 'text-[#EF4444]' : 'text-[#F5F7FA]'
            }`}
          >
            {stats.restricted}
          </p>
        </Card>
        <Card className="p-3.5">
          <span className="text-[11px] font-medium text-[#9AA7B2] block">
            Total Monitors Created
          </span>
          <p className="text-lg font-semibold font-mono mt-1 text-[#2BABC4]">
            {stats.totalMonitors}
          </p>
        </Card>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="h-4 w-4 text-[#9AA7B2] absolute left-3 top-2.5" />
        <Input
          placeholder="Search user by email..."
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {loading ? (
        <Card className="p-5 space-y-3">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : (
        <>
          {/* Desktop Table */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#26323F] text-[11px] font-semibold uppercase tracking-wider text-[#9AA7B2] bg-[#141B22]">
                    <th className="py-3 px-4">User Email</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Monitors Used</th>
                    <th className="py-3 px-4">Monitor Limit</th>
                    <th className="py-3 px-4">Joined</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26323F]/70 text-xs">
                  {filtered.map((u) => {
                    const isSaving = savingId === u.id;
                    const draft = quotaDrafts[u.id] ?? u.max_monitors;
                    const quotaChanged = draft !== u.max_monitors;
                    return (
                      <tr key={u.id} className="hover:bg-[#1D2630]/40">
                        <td className="py-3 px-4 font-medium text-[#F5F7FA]">
                          <div className="flex items-center gap-2">
                            <span>{u.email}</span>
                            {u.is_admin && (
                              <Badge variant="accent">Admin</Badge>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {u.is_blocked ? (
                            <Badge variant="error">Restricted</Badge>
                          ) : (
                            <Badge variant="success">Active</Badge>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[#F5F7FA]">
                          {u.monitor_count} / {u.max_monitors}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              max={100}
                              value={draft}
                              onChange={(e) =>
                                setQuotaDrafts((prev) => ({
                                  ...prev,
                                  [u.id]: Number(e.target.value),
                                }))
                              }
                              className="h-7 w-20 text-xs font-mono"
                            />
                            {quotaChanged && (
                              <Button
                                size="sm"
                                className="h-7 px-2 text-xs"
                                disabled={isSaving}
                                onClick={() => handleSaveQuota(u)}
                              >
                                <Check className="h-3 w-3" />
                                Save
                              </Button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-[#9AA7B2]">
                          {formatDateTime(u.created_at, profile.timezone)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {!u.is_admin && (
                            <Button
                              variant={u.is_blocked ? 'secondary' : 'destructive'}
                              size="sm"
                              className="h-7 text-xs"
                              disabled={isSaving}
                              onClick={() => handleToggleRestrict(u)}
                            >
                              {u.is_blocked ? (
                                <>
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                  Unblock
                                </>
                              ) : (
                                <>
                                  <Ban className="h-3.5 w-3.5" />
                                  Restrict
                                </>
                              )}
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Mobile Cards */}
          <div className="grid gap-3 md:hidden">
            {filtered.map((u) => {
              const isSaving = savingId === u.id;
              const draft = quotaDrafts[u.id] ?? u.max_monitors;
              const quotaChanged = draft !== u.max_monitors;
              return (
                <Card key={u.id} className="p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-[#F5F7FA] truncate">
                      {u.email}
                    </span>
                    {u.is_admin ? (
                      <Badge variant="accent">Admin</Badge>
                    ) : u.is_blocked ? (
                      <Badge variant="error">Restricted</Badge>
                    ) : (
                      <Badge variant="success">Active</Badge>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[#9AA7B2]">
                    <span>Monitors Used</span>
                    <span className="font-mono text-[#F5F7FA]">
                      {u.monitor_count} / {u.max_monitors}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#9AA7B2]">Max Monitors</span>
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        value={draft}
                        onChange={(e) =>
                          setQuotaDrafts((prev) => ({
                            ...prev,
                            [u.id]: Number(e.target.value),
                          }))
                        }
                        className="h-7 w-20 text-xs font-mono"
                      />
                      {quotaChanged && (
                        <Button
                          size="sm"
                          className="h-7 px-2"
                          disabled={isSaving}
                          onClick={() => handleSaveQuota(u)}
                        >
                          Save
                        </Button>
                      )}
                    </div>
                  </div>
                  {!u.is_admin && (
                    <Button
                      variant={u.is_blocked ? 'secondary' : 'destructive'}
                      size="sm"
                      className="w-full"
                      disabled={isSaving}
                      onClick={() => handleToggleRestrict(u)}
                    >
                      {u.is_blocked ? 'Unblock User' : 'Restrict User'}
                    </Button>
                  )}
                </Card>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
