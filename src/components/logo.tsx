import { cn } from '@/lib/utils';
import { MARK_FILL, MARK_HAIRLINES } from '@/lib/mark';

/** Draws in the current text colour, so it reads on any background it is given. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      className={cn('h-7 w-7 shrink-0', className)}
    >
      <path fill="currentColor" fillRule="evenodd" d={MARK_FILL} />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth={0.6}
        strokeLinecap="round"
        d={MARK_HAIRLINES}
      />
    </svg>
  );
}
