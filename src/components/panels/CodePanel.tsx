import { AlertTriangle, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CodeEditor } from '@/components/editor/CodeEditor';
import { Button } from '@/components/ui/button';
import type { CompilerState } from '@/hooks/useCadCompiler';
import { cn } from '@/lib/utils';

export interface CodePanelProps {
  code: string;
  onCodeChange: (value: string) => void;
  onRun: (value: string) => void;
  compiler: CompilerState;
}

export function CodePanel({ code, onCodeChange, onRun, compiler }: CodePanelProps) {
  const [draft, setDraft] = useState(code);

  useEffect(() => {
    setDraft(code);
  }, [code]);

  const lineCount = draft.split('\n').length;

  const update = (value: string): void => {
    setDraft(value);
    onCodeChange(value);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 pb-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[11px] text-muted-foreground">model.scad</span>
          <span className="text-2xs text-muted-foreground/50">{lineCount} lines</span>
        </div>
        <Button
          size="sm"
          variant="subtle"
          onClick={() => onRun(draft)}
          disabled={compiler.status === 'compiling' || !draft.trim()}
          title="Compile now (Ctrl/Cmd + Enter)"
        >
          <Play className="h-3.5 w-3.5" />
          Run
        </Button>
      </div>

      <CodeEditor value={draft} onChange={update} onRun={() => onRun(draft)} />

      {compiler.status === 'error' && compiler.error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/35 bg-destructive/[0.07] px-2.5 py-2">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-destructive" />
          <p className="min-w-0 break-words text-[11px] leading-relaxed text-destructive-foreground/85">
            {compiler.error}
          </p>
        </div>
      )}

      <div className="flex items-center justify-between text-2xs text-muted-foreground/60">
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
            ? `Compiled in ${compiler.metrics?.durationMs ?? 0} ms`
            : compiler.status === 'compiling'
              ? 'Compiling…'
              : compiler.status === 'error'
                ? 'Compile error'
                : 'Not compiled'}
        </span>
        <span className="font-mono">Ctrl/⌘ + Enter</span>
      </div>
    </div>
  );
}
