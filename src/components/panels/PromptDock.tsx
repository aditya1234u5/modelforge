import { AlertTriangle, ImagePlus, Loader2, Settings2, Sparkles, Wand2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Hint } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

export interface PromptDockProps {
  prompt: string;
  onPromptChange: (value: string) => void;
  onGenerate: () => void;
  generating: boolean;
  error: string | null;
  onDismissError: () => void;
  onOpenSettings: () => void;
  onOpenImage: () => void;
  examples: string[];
  showExamples: boolean;
  aiConfigured: boolean;
  onExample: (prompt: string) => void;
}

export function PromptDock({
  prompt,
  onPromptChange,
  onGenerate,
  generating,
  error,
  onDismissError,
  onOpenSettings,
  onOpenImage,
  examples,
  showExamples,
  aiConfigured,
  onExample,
}: PromptDockProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 108)}px`;
  }, [prompt]);

  const submit = (): void => {
    if (!prompt.trim() || generating) return;
    onGenerate();
  };

  return (
    <div className="shrink-0 border-t border-border/70 bg-panel/75 px-3 pb-2.5 pt-2.5 backdrop-blur-xl">
      <div className="mx-auto w-full max-w-3xl">
        <div
          className={cn(
            'flex items-end gap-2 rounded-xl border bg-black/25 p-1.5 transition-colors',
            focused ? 'border-primary/45 shadow-[0_0_0_3px_hsl(var(--primary)/0.08)]' : 'border-border/70',
          )}
        >
          <div className="mb-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10">
            <Sparkles className={cn('h-3.5 w-3.5 text-primary', generating && 'animate-pulse')} />
          </div>

          <textarea
            ref={textareaRef}
            value={prompt}
            rows={1}
            onChange={(event) => onPromptChange(event.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="Describe a part — e.g. a cylindrical container, 80 mm diameter, 100 mm tall, with a screw-on lid"
            aria-label="Describe the model to generate"
            className="max-h-[108px] min-h-[34px] flex-1 resize-none bg-transparent px-1 py-1.5 text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60"
          />

          <div className="mb-0.5 flex items-center gap-1">
            <Hint label="Reconstruct from an image">
              <Button size="icon" variant="ghost" onClick={onOpenImage} aria-label="Generate from image">
                <ImagePlus className="h-4 w-4" />
              </Button>
            </Hint>
            <Button onClick={submit} disabled={!prompt.trim() || generating} className="gap-1.5">
              {generating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
              {generating ? 'Generating' : 'Generate'}
              <kbd className="ml-0.5 hidden rounded border border-black/20 bg-black/20 px-1 text-[9px] font-normal text-primary-foreground/70 sm:inline">
                ⌘↵
              </kbd>
            </Button>
          </div>
        </div>

        {generating && (
          <div className="mt-1.5 flex items-center gap-2 px-1 text-2xs text-muted-foreground">
            <span className="flex gap-1">
              <span className="h-1 w-1 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
              <span className="h-1 w-1 animate-bounce rounded-full bg-primary" />
            </span>
            Writing parametric OpenSCAD and compiling it in your browser…
          </div>
        )}

        {error && !generating && (
          <div className="mt-1.5 flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/[0.06] px-2 py-1.5">
            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0 text-destructive" />
            <p className="min-w-0 flex-1 text-[11px] leading-relaxed text-destructive-foreground/85">{error}</p>
            {/not configured|AI_API_KEY|provider/i.test(error) && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex shrink-0 items-center gap-1 text-[11px] text-primary hover:underline"
              >
                <Settings2 className="h-3 w-3" />
                Setup
              </button>
            )}
            <button
              type="button"
              onClick={onDismissError}
              className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground"
              aria-label="Dismiss error"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {!aiConfigured && !generating && !error && (
          <p className="mt-1.5 flex items-center gap-1.5 px-1 text-2xs text-muted-foreground/70">
            <AlertTriangle className="h-3 w-3 text-warning" />
            AI is not configured yet — add an API key to `.env`.
            <button type="button" onClick={onOpenSettings} className="text-primary hover:underline">
              How to configure
            </button>
          </p>
        )}

        {showExamples && !generating && examples.length > 0 && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-0.5">
            <span className="text-2xs text-muted-foreground/50">Try:</span>
            {examples.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => onExample(example)}
                className="max-w-full truncate rounded-full border border-border/70 bg-white/[0.03] px-2.5 py-1 text-2xs text-muted-foreground transition-colors hover:border-primary/30 hover:text-foreground"
                title={example}
              >
                {example}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
