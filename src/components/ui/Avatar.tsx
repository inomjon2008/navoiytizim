import { useEffect, useState } from 'react';
import { avatarColors, cn, initials } from '@/lib/utils';

const SIZES = {
  xs: 'size-6 text-[10px]',
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-lg',
  xl: 'size-20 text-2xl',
  '2xl': 'size-28 text-3xl',
} as const;

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  size?: keyof typeof SIZES;
  className?: string;
  status?: 'online' | 'offline' | null;
}

/** Rasm bo'lmasa yoki yuklanmasa — ism bosh harflari bilan toza avatar */
export function Avatar({ src, name, size = 'md', className, status }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const { bg, fg } = avatarColors(name);
  const showImage = Boolean(src) && !failed;
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={name ?? ''}
          loading="lazy"
          onError={() => setFailed(true)}
          className={cn('rounded-full object-cover ring-2 ring-white dark:ring-zinc-900', SIZES[size])}
        />
      ) : (
        <span
          className={cn('inline-flex items-center justify-center rounded-full font-semibold ring-2 ring-white dark:ring-zinc-900', SIZES[size])}
          style={{ backgroundColor: bg, color: fg }}
          aria-label={name ?? undefined}
        >
          {initials(name)}
        </span>
      )}
      {status && (
        <span
          className={cn(
            'absolute bottom-0 right-0 size-2.5 rounded-full ring-2 ring-white dark:ring-zinc-900',
            status === 'online' ? 'bg-emerald-500' : 'bg-zinc-300',
          )}
        />
      )}
    </span>
  );
}

export function AvatarGroup({ people, max = 4 }: { people: { name: string; src?: string | null }[]; max?: number }) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <div className="flex -space-x-2">
      {shown.map((p, i) => (
        <Avatar key={i} src={p.src} name={p.name} size="sm" />
      ))}
      {rest > 0 && (
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-600 ring-2 ring-white dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-900">
          +{rest}
        </span>
      )}
    </div>
  );
}
