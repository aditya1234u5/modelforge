import type { CompilerState } from '@/hooks/useCadCompiler';
import type { SessionUser } from '@/types';
import { cn } from '@/lib/utils';

export function StatusBar({
  compiler,
  parameterCount,
  user,
  unsaved,
}: {
  compiler: CompilerState;
  parameterCount: number;
  user: SessionUser | null;
  unsaved: boolean;
}) {
  return (
    <footer className="flex h-7 shrink-0 items-center gap-3 border-t border-border/70 bg-panel/80 px-3 text-2xs text-muted-foreground/75">
      <span className="flex items-center gap-1.5">
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            compiler.status === 'ready' && 'bg-success',
            compiler.status === 'compiling' && 'animate-pulse bg-warning',
            compiler.status === 'error' && 'bg-destructive',
            compiler.status === 'idle' && 'bg-muted-foreground/40',
          )}
        />
        {compiler.status === 'ready'
          ? 'Geometry ready'
          : compiler.status === 'compiling'
            ? 'Compiling'
            : compiler.status === 'error'
              ? 'Compile error'
              : 'Idle'}
      </span>

      <span className="hidden items-center gap-1 sm:flex">
        <span className="text-border">·</span>
        OpenSCAD WASM
      </span>
      <span className="hidden items-center gap-1 md:flex">
        <span className="text-border">·</span>
        manifold
      </span>
      <span className="hidden items-center gap-1 md:flex">
        <span className="text-border">·</span>
        {parameterCount} parameters
      </span>

      <span className="ml-auto flex items-center gap-3">
        <span className="hidden sm:inline">millimetres</span>
        <span className="hidden items-center gap-1 sm:flex">
          <span className="text-border">·</span>
          {user?.mode === 'local' ? 'Local workspace' : user?.email ?? 'Not signed in'}
        </span>
        {unsaved && (
          <span className="flex items-center gap-1 text-warning">
            <span className="text-border">·</span>
            unsaved
          </span>
        )}
      </span>
    </footer>
  );
}
