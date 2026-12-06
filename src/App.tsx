import { useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import { BRAND } from '@/config/brand';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { useMonitors } from '@/hooks/useMonitors';
import { AppShell } from '@/components/layout/AppShell';
import { MonitorFormModal } from '@/components/monitors/MonitorFormModal';
import { DeleteMonitorDialog } from '@/components/monitors/DeleteMonitorDialog';
import { AuthPage } from '@/pages/AuthPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { MonitorsPage } from '@/pages/MonitorsPage';
import { MonitorDetailPage } from '@/pages/MonitorDetailPage';
import { HistoryPage } from '@/pages/HistoryPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { AdminPage } from '@/pages/AdminPage';
import { Button } from '@/components/ui/button';
import type { Monitor, MonitorFormInput } from '@/types/database';

function ProtectedDashboard() {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();
  const {
    monitors,
    loading,
    error,
    checkingIds,
    summary,
    refresh,
    createMonitor,
    updateMonitor,
    togglePause,
    deleteMonitor,
    triggerManualCheck,
  } = useMonitors();

  const [formOpen, setFormOpen] = useState(false);
  const [editingMonitor, setEditingMonitor] = useState<Monitor | null>(null);
  const [deletingMonitor, setDeletingMonitor] = useState<Monitor | null>(null);

  const openAddModal = () => {
    setEditingMonitor(null);
    setFormOpen(true);
  };

  const openEditModal = (monitor: Monitor) => {
    setEditingMonitor(monitor);
    setFormOpen(true);
  };

  const handleFormSubmit = async (input: MonitorFormInput) => {
    if (editingMonitor) {
      return updateMonitor(editingMonitor.id, input);
    }
    return createMonitor(input);
  };

  const handleCheckNow = async (monitor: Monitor) => {
    const res = await triggerManualCheck(monitor.id);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    const status = res.result?.status;
    const ms = res.result?.responseTimeMs;
    if (status === 'up') {
      toast.success(`${monitor.name} is UP (${ms ?? 0} ms)`);
    } else {
      toast.error(
        `${monitor.name} is DOWN: ${res.result?.errorMessage ?? 'Check failed'}`,
      );
    }
  };

  const handleTogglePause = async (monitor: Monitor) => {
    const { error: err } = await togglePause(monitor);
    if (err) {
      toast.error(err);
    } else {
      toast.success(
        monitor.is_active
          ? `Paused "${monitor.name}".`
          : `Resumed "${monitor.name}".`,
      );
    }
  };

  const handleConfirmDelete = async (id: string) => {
    const target = monitors.find((m) => m.id === id);
    const { error: err } = await deleteMonitor(id);
    if (err) {
      toast.error(err);
    } else {
      toast.success(`Deleted "${target?.name ?? 'monitor'}".`);
      if (window.location.pathname.includes(id)) {
        navigate('/monitors');
      }
    }
  };

  const tz = profile?.timezone;

  if (profile?.is_blocked) {
    return (
      <div className="min-h-screen bg-[#101820] flex items-center justify-center px-4">
        <div className="max-w-md w-full rounded-xl border border-[#EF4444]/30 bg-[#171E26] p-6 text-center space-y-4">
          <h1 className="text-base font-semibold text-[#EF4444]">
            Account Restricted
          </h1>
          <p className="text-xs text-[#9AA7B2]">
            Your account has been restricted by an administrator. Your active monitors have been paused.
          </p>
          <Button variant="outline" size="sm" onClick={signOut}>
            Sign Out
          </Button>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      onAddMonitor={openAddModal}
      overallStatus={{
        total: summary.total,
        up: summary.up,
        down: summary.down,
        paused: summary.paused,
      }}
    >
      <Routes>
        <Route
          path="/"
          element={
            <OverviewPage
              monitors={monitors}
              loading={loading}
              error={error}
              timezone={tz}
              checkingIds={checkingIds}
              summary={summary}
              onRefresh={refresh}
              onAddMonitor={openAddModal}
              onCheckNow={handleCheckNow}
              onTogglePause={handleTogglePause}
              onEdit={openEditModal}
              onDelete={setDeletingMonitor}
            />
          }
        />
        <Route
          path="/monitors"
          element={
            <MonitorsPage
              monitors={monitors}
              loading={loading}
              timezone={tz}
              checkingIds={checkingIds}
              onAddMonitor={openAddModal}
              onCheckNow={handleCheckNow}
              onTogglePause={handleTogglePause}
              onEdit={openEditModal}
              onDelete={setDeletingMonitor}
            />
          }
        />
        <Route
          path="/monitors/:id"
          element={
            <MonitorDetailPage
              monitors={monitors}
              timezone={tz}
              checkingIds={checkingIds}
              onCheckNow={handleCheckNow}
              onTogglePause={handleTogglePause}
              onEdit={openEditModal}
              onDelete={setDeletingMonitor}
            />
          }
        />
        <Route
          path="/history"
          element={<HistoryPage monitors={monitors} timezone={tz} />}
        />
        <Route
          path="/analytics"
          element={<AnalyticsPage monitors={monitors} />}
        />
        <Route
          path="/settings"
          element={
            profile?.is_admin ? <SettingsPage /> : <Navigate to="/" replace />
          }
        />
        <Route
          path="/admin"
          element={
            profile?.is_admin ? <AdminPage /> : <Navigate to="/" replace />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <MonitorFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        initialMonitor={editingMonitor}
        onSubmit={handleFormSubmit}
      />

      <DeleteMonitorDialog
        monitor={deletingMonitor}
        onClose={() => setDeletingMonitor(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}

function AppRoutes() {
  const { session, loading, isPasswordRecovery } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#101820] flex items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-[#9AA7B2]">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#2BABC4] border-t-transparent" />
          <span>Loading {BRAND.name}...</span>
        </div>
      </div>
    );
  }

  if (!session || isPasswordRecovery) {
    return <AuthPage />;
  }

  return <ProtectedDashboard />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
        <Toaster
          theme="dark"
          position="bottom-right"
          toastOptions={{
            style: {
              background: '#171E26',
              border: '1px solid #26323F',
              color: '#F5F7FA',
            },
          }}
        />
      </BrowserRouter>
    </AuthProvider>
  );
}
