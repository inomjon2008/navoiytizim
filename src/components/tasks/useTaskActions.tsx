import { useState, type ReactNode } from 'react';
import { Ban, CircleCheck, Pencil, Play, RotateCcw, Send, Trash2, Undo2 } from 'lucide-react';
import { ConfirmDialog, Select, type MenuItem } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { formatUZS } from '@/lib/format';
import { tasksApi } from '@/services/api';
import type { TaskStatus, TaskView } from '@/types';
import { ApproveTaskModal } from './ApproveTaskModal';
import { TaskFormModal } from './TaskFormModal';

type Dialog =
  | { kind: 'revoke'; task: TaskView }
  | { kind: 'reject'; task: TaskView }
  | { kind: 'cancel'; task: TaskView }
  | { kind: 'delete'; task: TaskView }
  | null;

/**
 * Vazifa amallari (ro'yxat va batafsil sahifada bir xil).
 * Rol va holatga qarab faqat ruxsat etilgan amallar ko'rsatiladi.
 */
export function useTaskActions(onChanged: () => void, opts: { onDeleted?: () => void } = {}) {
  const { isAdmin, employee, settings } = useAuth();
  const toast = useToast();
  const [approveTask, setApproveTask] = useState<TaskView | null>(null);
  const [editTask, setEditTask] = useState<TaskView | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [revokeStatus, setRevokeStatus] = useState<TaskStatus>('in_progress');

  const employeeAction = async (task: TaskView, status: TaskStatus, msg: string) => {
    try {
      await tasksApi.employeeSetStatus(task.id, status);
      toast.success(msg);
      onChanged();
    } catch (e) {
      toast.error(e);
    }
  };

  const menuFor = (t: TaskView): MenuItem[] => {
    if (isAdmin) {
      return [
        { label: 'Tasdiqlash', icon: <CircleCheck />, tone: 'success', onClick: () => setApproveTask(t), hidden: t.is_approved || t.status === 'cancelled' || !t.employee_id },
        { label: 'Tahrirlash', icon: <Pencil />, onClick: () => setEditTask(t), hidden: t.status === 'cancelled' },
        { label: 'Qaytarish (rad etish)', icon: <Undo2 />, onClick: () => setDialog({ kind: 'reject', task: t }), hidden: !t.awaiting_approval },
        {
          label: 'Tasdiqni bekor qilish',
          icon: <RotateCcw />,
          tone: 'danger',
          onClick: () => {
            setRevokeStatus('in_progress');
            setDialog({ kind: 'revoke', task: t });
          },
          hidden: !t.is_approved,
        },
        { label: 'Vazifani bekor qilish', icon: <Ban />, tone: 'danger', onClick: () => setDialog({ kind: 'cancel', task: t }), hidden: t.status === 'cancelled' || t.is_approved },
        { label: "O'chirish", icon: <Trash2 />, tone: 'danger', onClick: () => setDialog({ kind: 'delete', task: t }), hidden: t.is_approved || t.status === 'completed' },
      ];
    }
    if (!employee || t.employee_id !== employee.id || t.is_approved) return [];
    const canSubmit = settings?.employees_can_submit ?? true;
    return [
      { label: 'Boshlash', icon: <Play />, onClick: () => void employeeAction(t, 'in_progress', 'Vazifa boshlandi'), hidden: t.status !== 'pending' },
      {
        label: 'Bajarildi deb topshirish',
        icon: <Send />,
        tone: 'success',
        onClick: () => void employeeAction(t, 'completed', 'Topshirildi — admin tasdig\'i kutilmoqda'),
        hidden: !canSubmit || !(t.status === 'pending' || t.status === 'in_progress'),
      },
      { label: 'Topshirishni qaytarib olish', icon: <Undo2 />, onClick: () => void employeeAction(t, 'in_progress', 'Vazifa qaytarib olindi'), hidden: !t.awaiting_approval },
    ];
  };

  const close = () => setDialog(null);

  const modals: ReactNode = (
    <>
      <ApproveTaskModal task={approveTask} onClose={() => setApproveTask(null)} onDone={onChanged} />
      <TaskFormModal open={Boolean(editTask)} task={editTask} onClose={() => setEditTask(null)} onSaved={() => onChanged()} />

      <ConfirmDialog
        open={dialog?.kind === 'revoke'}
        onClose={close}
        title="Tasdiqni bekor qilasizmi?"
        description={
          dialog?.task && (
            <>
              <b>{dialog.task.title}</b> uchun {formatUZS(dialog.task.amount)} xodim daromadidan ayriladi. Yozuv tarixda saqlanib qoladi.
            </>
          )
        }
        confirmText="Bekor qilish"
        requireReason
        onConfirm={async (reason) => {
          if (!dialog?.task) return;
          try {
            await tasksApi.revoke(dialog.task.id, reason, revokeStatus);
            toast.success('Tasdiq bekor qilindi', 'Daromad qayta hisoblandi');
            onChanged();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      >
        <Select
          label="Vazifa qaysi holatga qaytsin?"
          value={revokeStatus}
          onChange={(e) => setRevokeStatus(e.target.value as TaskStatus)}
          options={[
            { value: 'in_progress', label: 'Jarayonda (qayta ishlash)' },
            { value: 'pending', label: 'Kutilmoqda' },
            { value: 'cancelled', label: 'Bekor qilingan' },
          ]}
        />
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === 'reject'}
        onClose={close}
        tone="primary"
        title="Vazifani qaytarish"
        description="Vazifa xodimga 'Jarayonda' holatida qaytadi. Sababini yozing — xodim ko'radi."
        confirmText="Qaytarish"
        requireReason
        reasonPlaceholder="Masalan: dizayn talabga mos emas, qayta ishlang"
        onConfirm={async (reason) => {
          if (!dialog?.task) return;
          try {
            await tasksApi.reject(dialog.task.id, reason);
            toast.success('Vazifa qaytarildi');
            onChanged();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />

      <ConfirmDialog
        open={dialog?.kind === 'cancel'}
        onClose={close}
        title="Vazifani bekor qilasizmi?"
        description="Bekor qilingan vazifa oylik hisobiga kirmaydi."
        confirmText="Ha, bekor qilish"
        onConfirm={async () => {
          if (!dialog?.task) return;
          try {
            await tasksApi.update(dialog.task.id, { status: 'cancelled' });
            toast.success('Vazifa bekor qilindi');
            onChanged();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />

      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onClose={close}
        title="Vazifani o'chirasizmi?"
        description="Bu amalni ortga qaytarib bo'lmaydi. Moliyaviy tarixi bor vazifalarni o'chirib bo'lmaydi."
        confirmText="O'chirish"
        onConfirm={async () => {
          if (!dialog?.task) return;
          try {
            await tasksApi.remove(dialog.task.id);
            toast.success("Vazifa o'chirildi");
            opts.onDeleted ? opts.onDeleted() : onChanged();
          } catch (e) {
            toast.error(e);
            throw e;
          }
        }}
      />
    </>
  );

  return { menuFor, modals, openApprove: setApproveTask, openEdit: setEditTask };
}
