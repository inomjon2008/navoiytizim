import { CircleCheck, Clock3, Hourglass } from 'lucide-react';
import { Badge } from '@/components/ui';
import { TASK_STATUS_LABELS, TASK_STATUS_TONES } from '@/lib/constants';
import type { TaskView } from '@/types';

export function TaskStatusBadge({ task }: { task: Pick<TaskView, 'status' | 'is_approved' | 'awaiting_approval' | 'is_overdue'> }) {
  if (task.status === 'completed' && task.is_approved) {
    return (
      <Badge tone="green" icon={<CircleCheck />}>
        Tasdiqlangan
      </Badge>
    );
  }
  if (task.awaiting_approval) {
    return (
      <Badge tone="amber" icon={<Hourglass />}>
        Tasdiq kutilmoqda
      </Badge>
    );
  }
  if (task.is_overdue) {
    return (
      <Badge tone="red" icon={<Clock3 />}>
        Muddati o'tgan
      </Badge>
    );
  }
  return (
    <Badge tone={TASK_STATUS_TONES[task.status]} dot>
      {TASK_STATUS_LABELS[task.status]}
    </Badge>
  );
}
