import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { LogOut, Save } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BRAND } from '@/config/brand';
import { useAuth } from '@/contexts/AuthContext';
import { getLocalTimezone } from '@/lib/formatters';
import type { IntervalMinutes } from '@/types/database';

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
];

export function SettingsPage() {
  const { user, profile, updateProfile, updatePassword, signOut } = useAuth();
  const detectedTz = getLocalTimezone();

  const [defaultInterval, setDefaultInterval] = useState<IntervalMinutes>(
    profile?.default_interval_minutes ?? BRAND.monitoring.defaultIntervalMinutes,
  );
  const [timezone, setTimezone] = useState<string>(
    profile?.timezone || detectedTz,
  );
  const [autoRefresh, setAutoRefresh] = useState<0 | 15 | 30 | 60>(
    profile?.auto_refresh_seconds ?? 30,
  );
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (profile) {
      setDefaultInterval(profile.default_interval_minutes);
      setTimezone(profile.timezone || detectedTz);
      setAutoRefresh(profile.auto_refresh_seconds);
    }
  }, [profile, detectedTz]);

  const timezoneOptions = Array.from(
    new Set([detectedTz, timezone, ...COMMON_TIMEZONES].filter(Boolean)),
  );

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    const { error } = await updateProfile({
      default_interval_minutes: defaultInterval,
      timezone,
      auto_refresh_seconds: autoRefresh,
    });
    setSavingPrefs(false);
    if (error) {
      toast.error(error);
    } else {
      toast.success('Preferences saved.');
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Passwords do not match.');
      return;
    }
    setSavingPassword(true);
    const { error } = await updatePassword(newPassword);
    setSavingPassword(false);
    if (error) {
      toast.error(error);
    } else {
      toast.success('Password updated.');
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-lg font-semibold text-[#F5F7FA]">Settings</h1>
        <p className="text-xs text-[#9AA7B2]">
          Manage your profile, monitoring defaults, and display preferences.
        </p>
      </div>

      {/* Account Info */}
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>Your authenticated account details.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="space-y-1.5">
            <Label>Email Address</Label>
            <Input value={user?.email ?? ''} disabled />
          </div>
          <div className="space-y-1.5">
            <Label>User ID</Label>
            <Input value={user?.id ?? ''} disabled className="font-mono text-xs" />
          </div>
        </CardContent>
      </Card>

      {/* Monitoring & Dashboard Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>Monitoring & Dashboard Preferences</CardTitle>
          <CardDescription>
            Customize default intervals, local timezone formatting, and dashboard refresh rate.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePreferences} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Default Monitoring Interval</Label>
              <div className="grid grid-cols-3 gap-2">
                {BRAND.monitoring.intervals.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDefaultInterval(opt.value)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      defaultInterval === opt.value
                        ? 'border-[#2BABC4] bg-[#2BABC4]/15 text-[#2BABC4]'
                        : 'border-[#26323F] bg-[#101820] text-[#9AA7B2] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="pref-tz">Display Timezone</Label>
                <select
                  id="pref-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-[#26323F] bg-[#101820] px-3 text-sm text-[#F5F7FA] focus:outline-none focus:ring-2 focus:ring-[#2BABC4]/50"
                >
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz} {tz === detectedTz ? '(Detected)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pref-refresh">Dashboard UI Auto-Refresh</Label>
                <select
                  id="pref-refresh"
                  value={autoRefresh}
                  onChange={(e) =>
                    setAutoRefresh(Number(e.target.value) as 0 | 15 | 30 | 60)
                  }
                  className="flex h-9 w-full rounded-lg border border-[#26323F] bg-[#101820] px-3 text-sm text-[#F5F7FA] focus:outline-none focus:ring-2 focus:ring-[#2BABC4]/50"
                >
                  <option value={0}>Off (manual refresh only)</option>
                  <option value={15}>Every 15 seconds</option>
                  <option value={30}>Every 30 seconds</option>
                  <option value={60}>Every 60 seconds</option>
                </select>
              </div>
            </div>

            <Button type="submit" size="sm" disabled={savingPrefs}>
              <Save className="h-3.5 w-3.5" />
              {savingPrefs ? 'Saving...' : 'Save Preferences'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Password Management */}
      <Card>
        <CardHeader>
          <CardTitle>Account Security</CardTitle>
          <CardDescription>Update your account password.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdatePassword} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-pw">New Password</Label>
                <Input
                  id="new-pw"
                  type="password"
                  placeholder="Min. 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm-pw">Confirm Password</Label>
                <Input
                  id="confirm-pw"
                  type="password"
                  placeholder="Repeat password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              disabled={savingPassword}
            >
              {savingPassword ? 'Updating...' : 'Update Password'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Sign Out */}
      <Card>
        <CardContent className="p-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#F5F7FA]">Sign Out</p>
            <p className="text-xs text-[#9AA7B2]">
              End your current browser session. Background monitoring continues uninterrupted.
            </p>
          </div>
          <Button variant="destructive" size="sm" onClick={signOut}>
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
