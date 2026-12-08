import { useEffect, useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { Avatar, Button, Input, Modal, Textarea } from '@/components/ui';
import { useToast } from '@/contexts/ToastContext';
import { formatUZS } from '@/lib/format';
import { todayISO } from '@/lib/dates';
import { tasksApi } from '@/services/api';
import type { TaskView } from '@/types';

interface Props {
  task: TaskView | null;
  onClose: () => void;
  onDone: () => void;
}

export function ApproveTaskModal({ task, onClose, onDone }: Props) {
  const toast = useToast();
  const today = todayISO();
  const [workDate, setWorkDate] = useState(today);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (task) {
      const d = task.work_date ?? (task.completed_at ? task.completed_at.slice(0, 10) : today);
      setWorkDate(d > today ? today : d);
      setNote('');
    }
  }, [task, today]);

  const submit = async () => {
    if (!task) return;
    setBusy(true);
    try {
      await tasksApi.approve(task.id, workDate, note);
      toast.success('Vazifa tasdiqlandi', `${task.employee_name ?? ''}: +${formatUZS(task.amount)}`);
      onDone();
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(task)}
      onClose={onClose}
      busy={busy}
      size="sm"
      title="Vazifani tasdiqlash"
      description="Tasdiqlangan summa xodimning shu kungi daromadiga avtomatik qo'shiladi"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Bekor qilish
          </Button>
          <Button variant="success" onClick={submit} loading={busy} icon={<CircleCheck className="size-4" />}>
            Tasdiqlash
          </Button>
        </>
      }
    >
      {task && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl border border-zinc-200 p-3 dark:border-zinc-800">
            <Avatar src={task.employee_photo} name={task.employee_name} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{task.title}</p>
              <p className="truncate text-xs text-zinc-500">
                {task.employee_name} · {task.quantity} × {formatUZS(task.unit_price)}
              </p>
            </div>
            <span className="tabular text-base font-bold text-emerald-600 dark:text-emerald-400">+{formatUZS(task.amount)}</span>
          </div>
          <Input
            label="Ish sanasi"
            type="date"
            max={today}
            value={workDate}
            onChange={(e) => setWorkDate(e.target.value)}
            hint="Daromad shu kunning hisobiga yoziladi"
          />
          <Textarea label="Izoh (ixtiyoriy)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: sifatli bajarildi" />
        </div>
      )}
    </Modal>
  );
}
