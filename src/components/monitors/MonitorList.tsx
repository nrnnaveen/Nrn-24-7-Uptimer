import { Link } from 'react-router-dom';
import {
  ExternalLink,
  Eye,
  Pause,
  Pencil,
  Play,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { StatusBadge } from '@/components/monitors/StatusBadge';
import {
  formatDateTime,
  formatRelativeTime,
  formatResponseTime,
} from '@/lib/formatters';
import type { Monitor } from '@/types/database';

interface MonitorListProps {
  monitors: Monitor[];
  timezone?: string;
  checkingIds: Set<string>;
  onCheckNow: (monitor: Monitor) => void;
  onTogglePause: (monitor: Monitor) => void;
  onEdit: (monitor: Monitor) => void;
  onDelete: (monitor: Monitor) => void;
}

export function MonitorList({
  monitors,
  timezone,
  checkingIds,
  onCheckNow,
  onTogglePause,
  onEdit,
  onDelete,
}: MonitorListProps) {
  return (
    <>
      {/* Desktop table */}
      <Card className="hidden md:block overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#26323F] text-[11px] font-semibold uppercase tracking-wider text-[#9AA7B2] bg-[#141B22]">
                <th className="py-3 px-4">Monitor</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">HTTP</th>
                <th className="py-3 px-4">Response</th>
                <th className="py-3 px-4">Interval</th>
                <th className="py-3 px-4">Last Checked</th>
                <th className="py-3 px-4">Next Check</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26323F]/70 text-sm">
              {monitors.map((monitor) => {
                const isChecking = checkingIds.has(monitor.id);
                return (
                  <tr
                    key={monitor.id}
                    className="hover:bg-[#1D2630]/50 transition-colors"
                  >
                    <td className="py-3.5 px-4 max-w-[260px]">
                      <Link
                        to={`/monitors/${monitor.id}`}
                        className="font-medium text-[#F5F7FA] hover:text-[#2BABC4] transition-colors block truncate"
                      >
                        {monitor.name}
                      </Link>
                      <a
                        href={monitor.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-[#9AA7B2] hover:text-[#F5F7FA] truncate max-w-full font-mono mt-0.5"
                      >
                        <span className="truncate">{monitor.url}</span>
                        <ExternalLink className="h-3 w-3 shrink-0" />
                      </a>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusBadge status={monitor.status} />
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-[#9AA7B2]">
                      {monitor.last_http_status ?? '—'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap font-mono text-xs text-[#F5F7FA]">
                      {formatResponseTime(monitor.last_response_time_ms)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-[#9AA7B2]">
                      Every {monitor.interval_minutes}m
                    </td>
                    <td
                      className="py-3.5 px-4 whitespace-nowrap text-xs text-[#9AA7B2]"
                      title={formatDateTime(monitor.last_checked_at, timezone)}
                    >
                      {formatRelativeTime(monitor.last_checked_at)}
                    </td>
                    <td
                      className="py-3.5 px-4 whitespace-nowrap text-xs text-[#9AA7B2]"
                      title={formatDateTime(monitor.next_check_at, timezone)}
                    >
                      {monitor.is_active
                        ? formatRelativeTime(monitor.next_check_at)
                        : 'Paused'}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Check Now"
                          disabled={isChecking}
                          onClick={() => onCheckNow(monitor)}
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin text-[#2BABC4]' : ''}`}
                          />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title={monitor.is_active ? 'Pause' : 'Resume'}
                          onClick={() => onTogglePause(monitor)}
                        >
                          {monitor.is_active ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5 text-[#22C55E]" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="View Details"
                          asChild
                        >
                          <Link to={`/monitors/${monitor.id}`}>
                            <Eye className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Edit"
                          onClick={() => onEdit(monitor)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Delete"
                          className="hover:text-[#EF4444]"
                          onClick={() => onDelete(monitor)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Mobile compact cards */}
      <div className="grid gap-3 md:hidden">
        {monitors.map((monitor) => {
          const isChecking = checkingIds.has(monitor.id);
          return (
            <Card key={monitor.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <Link
                    to={`/monitors/${monitor.id}`}
                    className="font-medium text-sm text-[#F5F7FA] hover:text-[#2BABC4] block truncate"
                  >
                    {monitor.name}
                  </Link>
                  <p className="text-xs text-[#9AA7B2] font-mono truncate mt-0.5">
                    {monitor.url}
                  </p>
                </div>
                <StatusBadge status={monitor.status} />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs rounded-lg bg-[#101820] p-2.5 border border-[#26323F]/60">
                <div>
                  <span className="text-[#9AA7B2] block">Response</span>
                  <span className="font-mono text-[#F5F7FA]">
                    {formatResponseTime(monitor.last_response_time_ms)}
                  </span>
                </div>
                <div>
                  <span className="text-[#9AA7B2] block">HTTP Status</span>
                  <span className="font-mono text-[#F5F7FA]">
                    {monitor.last_http_status ?? '—'}
                  </span>
                </div>
                <div>
                  <span className="text-[#9AA7B2] block">Last Check</span>
                  <span className="text-[#F5F7FA]">
                    {formatRelativeTime(monitor.last_checked_at)}
                  </span>
                </div>
                <div>
                  <span className="text-[#9AA7B2] block">Interval</span>
                  <span className="text-[#F5F7FA]">
                    Every {monitor.interval_minutes}m
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={isChecking}
                  onClick={() => onCheckNow(monitor)}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isChecking ? 'animate-spin' : ''}`}
                  />
                  {isChecking ? 'Checking' : 'Check Now'}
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
                <Button variant="outline" size="icon" asChild>
                  <Link to={`/monitors/${monitor.id}`} title="View Details">
                    <Eye className="h-3.5 w-3.5" />
                  </Link>
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => onEdit(monitor)}
                  title="Edit"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="hover:text-[#EF4444]"
                  onClick={() => onDelete(monitor)}
                  title="Delete"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
