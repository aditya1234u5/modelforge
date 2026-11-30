import { cn } from '@/lib/utils';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('h-6 w-6', className)} aria-hidden fill="none">
      <defs>
        <linearGradient id="mf-logo" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5eead4" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <path
        d="M16 2.8 28.2 9.4v13.2L16 29.2 3.8 22.6V9.4L16 2.8Z"
        stroke="url(#mf-logo)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M3.8 9.4 16 16l12.2-6.6M16 16v13.2" stroke="url(#mf-logo)" strokeWidth="1.1" strokeLinejoin="round" opacity="0.75" />
      <path d="M16 2.8v13.2" stroke="url(#mf-logo)" strokeWidth="1.1" opacity="0.35" />
    </svg>
  );
}

export function Logo({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', collapsed && 'justify-center')}>
      <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/20 bg-gradient-to-br from-primary/15 to-transparent">
        <LogoMark />
      </div>
      {!collapsed && (
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold leading-tight tracking-tight text-foreground">
            ModelForge
          </p>
          <p className="truncate text-[9.5px] uppercase tracking-[0.16em] text-muted-foreground/70">
            Text to CAD
          </p>
        </div>
      )}
    </div>
  );
}
