import React, { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { BRAND } from '@/config/brand';
import type { IntervalMinutes, Monitor, MonitorFormInput } from '@/types/database';
import {
  parseExpectedStatusCodes,
  validateMonitorUrl,
} from '@/lib/url-validation';
import { useAuth } from '@/contexts/AuthContext';

interface MonitorFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialMonitor?: Monitor | null;
  onSubmit: (input: MonitorFormInput) => Promise<{ error: string | null }>;
}

export function MonitorFormModal({
  open,
  onOpenChange,
  initialMonitor,
  onSubmit,
}: MonitorFormModalProps) {
  const { profile } = useAuth();
  const isEditing = Boolean(initialMonitor);

  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState<IntervalMinutes>(
    profile?.default_interval_minutes ?? BRAND.monitoring.defaultIntervalMinutes,
  );
  const [expectedCodesRaw, setExpectedCodesRaw] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFormError(null);
    if (initialMonitor) {
      setName(initialMonitor.name);
      setUrl(initialMonitor.url);
      setDescription(initialMonitor.description ?? '');
      setIntervalMinutes(initialMonitor.interval_minutes);
      setExpectedCodesRaw(
        initialMonitor.expected_status_codes?.length
          ? initialMonitor.expected_status_codes.join(', ')
          : '',
      );
      setIsActive(initialMonitor.is_active);
    } else {
      setName('');
      setUrl('');
      setDescription('');
      setIntervalMinutes(
        profile?.default_interval_minutes ?? BRAND.monitoring.defaultIntervalMinutes,
      );
      setExpectedCodesRaw('');
      setIsActive(true);
    }
  }, [open, initialMonitor, profile?.default_interval_minutes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!name.trim()) {
      setFormError('Monitor name is required.');
      return;
    }

    const urlResult = validateMonitorUrl(url);
    if (!urlResult.valid || !urlResult.normalizedUrl) {
      setFormError(urlResult.error ?? 'Invalid URL.');
      return;
    }

    const codesResult = parseExpectedStatusCodes(expectedCodesRaw);
    if (!codesResult.valid) {
      setFormError(codesResult.error ?? 'Invalid status codes.');
      return;
    }

    setSubmitting(true);
    const { error } = await onSubmit({
      name: name.trim(),
      url: urlResult.normalizedUrl,
      description: description.trim() || undefined,
      interval_minutes: intervalMinutes,
      expected_status_codes: codesResult.codes,
      is_active: isActive,
    });
    setSubmitting(false);

    if (error) {
      setFormError(error);
      toast.error(error);
      return;
    }

    toast.success(
      isEditing
        ? `Monitor "${name.trim()}" updated.`
        : `Monitor "${name.trim()}" created and scheduled.`,
    );
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {isEditing ? 'Edit Monitor' : 'Add New Monitor'}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? 'Update your endpoint URL, monitoring interval, or status expectations.'
              : 'Register a public HTTP/HTTPS endpoint (such as a Render app) for automated background checks.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#EF4444]">
              {formError}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="monitor-name">Monitor Name *</Label>
            <Input
              id="monitor-name"
              placeholder="My Portfolio"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="monitor-url">Website URL *</Label>
            <Input
              id="monitor-url"
              type="url"
              placeholder="https://example.onrender.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              maxLength={2048}
              required
            />
            <p className="text-[11px] text-[#9AA7B2]">
              Must be a publicly accessible HTTP or HTTPS endpoint.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label>Monitoring Interval *</Label>
            <div className="grid grid-cols-3 gap-2">
              {BRAND.monitoring.intervals.map((opt) => {
                const selected = intervalMinutes === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setIntervalMinutes(opt.value)}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#2BABC4] bg-[#2BABC4]/15 text-[#2BABC4]'
                        : 'border-[#26323F] bg-[#101820] text-[#9AA7B2] hover:text-[#F5F7FA]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="monitor-desc">Description (optional)</Label>
            <Input
              id="monitor-desc"
              placeholder="Production API keep-alive endpoint"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="monitor-codes">
              Expected HTTP Status Codes (optional)
            </Label>
            <Input
              id="monitor-codes"
              placeholder="Default: any 2xx or 3xx (e.g. 200, 204)"
              value={expectedCodesRaw}
              onChange={(e) => setExpectedCodesRaw(e.target.value)}
            />
            <p className="text-[11px] text-[#9AA7B2]">
              Leave blank to treat all 2xx and 3xx responses as UP.
            </p>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-[#26323F] bg-[#101820] px-3.5 py-2.5">
            <div>
              <p className="text-xs font-medium text-[#F5F7FA]">
                Enable Monitoring
              </p>
              <p className="text-[11px] text-[#9AA7B2]">
                Start automated scheduled checks immediately
              </p>
            </div>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting
                ? 'Saving...'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Monitor'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
