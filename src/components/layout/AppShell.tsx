import React, { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Clock,
  Globe,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { BRAND } from '@/config/brand';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, exact: true },
  { to: '/monitors', label: 'My Monitors', icon: Globe },
  { to: '/history', label: 'Monitoring History', icon: History },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

interface AppShellProps {
  children: React.ReactNode;
  onAddMonitor?: () => void;
  overallStatus?: {
    total: number;
    up: number;
    down: number;
    paused: number;
  };
}

export function AppShell({
  children,
  onAddMonitor,
  overallStatus,
}: AppShellProps) {
  const { user, profile, signOut } = useAuth();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const formattedClock = (() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: profile?.timezone || undefined,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(now);
    } catch {
      return now.toLocaleString();
    }
  })();

  const statusBadge = (() => {
    if (!overallStatus || overallStatus.total === 0) {
      return (
        <Badge variant="muted">
          <span className="h-1.5 w-1.5 rounded-full bg-[#9AA7B2]" />
          No Monitors
        </Badge>
      );
    }
    if (overallStatus.down > 0) {
      return (
        <Badge variant="error">
          <span className="h-1.5 w-1.5 rounded-full bg-[#EF4444]" />
          {overallStatus.down} Monitor{overallStatus.down > 1 ? 's' : ''} Down
        </Badge>
      );
    }
    if (overallStatus.up > 0) {
      return (
        <Badge variant="success">
          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
          All Systems Operational
        </Badge>
      );
    }
    return (
      <Badge variant="warning">
        <span className="h-1.5 w-1.5 rounded-full bg-[#F59E0B]" />
        Monitoring Pending / Paused
      </Badge>
    );
  })();

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center gap-2.5 px-4 py-5 border-b border-[#26323F]">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2BABC4]/15 border border-[#2BABC4]/30 text-[#2BABC4]">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <span className="text-sm font-semibold tracking-tight text-[#F5F7FA] block">
              {BRAND.name}
            </span>
            <span className="text-[11px] text-[#9AA7B2] block leading-none">
              Uptime & Keep-Alive
            </span>
          </div>
        </div>

        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#2BABC4]/15 text-[#2BABC4] border border-[#2BABC4]/25'
                      : 'text-[#9AA7B2] hover:bg-[#1D2630] hover:text-[#F5F7FA] border border-transparent'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="p-3 border-t border-[#26323F] space-y-2">
        <div className="rounded-lg bg-[#101820] border border-[#26323F] px-3 py-2.5">
          <p className="text-[11px] text-[#9AA7B2] uppercase tracking-wider font-medium">
            Signed in as
          </p>
          <p className="text-xs text-[#F5F7FA] truncate mt-0.5 font-medium">
            {user?.email}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-[#9AA7B2] hover:text-[#EF4444]"
          onClick={signOut}
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#101820] text-[#F5F7FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-[#26323F] bg-[#171E26] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-64 max-w-[80vw] bg-[#171E26] border-r border-[#26323F] h-full">
            <button
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1.5 text-[#9AA7B2] hover:bg-[#1D2630] hover:text-[#F5F7FA]"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 border-b border-[#26323F] bg-[#101820]/95 backdrop-blur-xs px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3 max-w-7xl mx-auto">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileNavOpen(true)}
                className="lg:hidden rounded-lg border border-[#26323F] bg-[#171E26] p-2 text-[#9AA7B2] hover:text-[#F5F7FA]"
                aria-label="Open navigation"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <p className="text-sm font-semibold text-[#F5F7FA] truncate">
                    Welcome back
                    {user?.email ? `, ${user.email.split('@')[0]}` : ''}
                  </p>
                  {statusBadge}
                </div>
                <p className="text-xs text-[#9AA7B2] flex items-center gap-1.5 mt-0.5">
                  <Clock className="h-3 w-3 shrink-0" />
                  <span>{formattedClock}</span>
                </p>
              </div>
            </div>

            {onAddMonitor && (
              <Button onClick={onAddMonitor} size="sm" className="shrink-0">
                <Plus className="h-4 w-4" />
                Add New Monitor
              </Button>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
