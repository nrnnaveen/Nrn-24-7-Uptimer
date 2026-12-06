import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Monitor } from '@/types/database';

interface DeleteMonitorDialogProps {
  monitor: Monitor | null;
  onClose: () => void;
  onConfirm: (id: string) => Promise<void>;
}

export function DeleteMonitorDialog({
  monitor,
  onClose,
  onConfirm,
}: DeleteMonitorDialogProps) {
  const [deleting, setDeleting] = useState(false);

  const handleConfirm = async () => {
    if (!monitor) return;
    setDeleting(true);
    await onConfirm(monitor.id);
    setDeleting(false);
    onClose();
  };

  return (
    <Dialog open={Boolean(monitor)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Delete Monitor</DialogTitle>
          <DialogDescription>
            Are you sure you want to delete{' '}
            <span className="font-medium text-[#F5F7FA]">{monitor?.name}</span>?
            All recorded check history and events for this monitor will be permanently removed.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={deleting}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleConfirm}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete Monitor'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
