import { SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Button } from '@/components/ui/button';
import type { CadParameter } from '@/types';
import { cn, formatNumber } from '@/lib/utils';

function ParameterRow({
  parameter,
  onCommit,
}: {
  parameter: CadParameter;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState(parameter.value);

  useEffect(() => {
    setDraft(parameter.value);
  }, [parameter.value, parameter.name]);

  const clamp = (value: number): number =>
    Math.min(parameter.max, Math.max(parameter.min, Number(value.toFixed(4))));

  const commit = (value: number): void => {
    if (!Number.isFinite(value)) return;
    const next = clamp(value);
    setDraft(next);
    if (next !== parameter.value) onCommit(next);
  };

  return (
    <div className="group rounded-lg border border-transparent px-1 py-1.5 transition-colors hover:border-border/60 hover:bg-white/[0.015]">
      <div className="flex items-center justify-between gap-2">
        <Label
          htmlFor={`param-${parameter.name}`}
          className="min-w-0 flex-1 cursor-default truncate text-[11.5px] text-foreground/80"
          title={parameter.comment ?? parameter.name}
        >
          {parameter.label}
        </Label>
        <div className="flex items-center gap-1">
          <input
            id={`param-${parameter.name}`}
            aria-label={parameter.label}
            type="number"
            inputMode="decimal"
            value={Number.isFinite(draft) ? draft : ''}
            min={parameter.min}
            max={parameter.max}
            step={parameter.step}
            onChange={(event) => {
              const parsed = Number(event.target.value);
              setDraft(Number.isNaN(parsed) ? 0 : parsed);
            }}
            onBlur={(event) => commit(Number(event.target.value))}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commit(Number(event.currentTarget.value));
                event.currentTarget.blur();
              }
            }}
            className="h-6 w-[58px] rounded border border-border/70 bg-black/30 px-1.5 text-right font-mono text-[11px] text-foreground outline-none transition-colors focus:border-primary/60 focus:ring-1 focus:ring-primary/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span
            className={cn(
              'w-4 text-2xs text-muted-foreground',
              !parameter.unit && 'invisible',
            )}
          >
            {parameter.unit || 'mm'}
          </span>
        </div>
      </div>
      <Slider
        className="mt-1"
        value={[Math.min(Math.max(draft, parameter.min), parameter.max)]}
        min={parameter.min}
        max={parameter.max}
        step={parameter.step}
        onValueChange={(next) => setDraft(next[0])}
        onValueCommit={(next) => commit(next[0])}
        aria-label={parameter.label}
      />
      <div className="flex justify-between font-mono text-[9.5px] text-muted-foreground/45">
        <span>{formatNumber(parameter.min)}</span>
        <span>{formatNumber(parameter.max)}</span>
      </div>
    </div>
  );
}

export interface ParameterPanelProps {
  parameters: CadParameter[];
  onParameterChange: (parameter: CadParameter, value: number) => void;
  onOpenCode: () => void;
}

export function ParameterPanel({ parameters, onParameterChange, onOpenCode }: ParameterPanelProps) {
  if (parameters.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-10 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/70 bg-white/[0.03]">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
        </div>
        <div>
          <p className="text-[13px] font-medium text-foreground">No numeric parameters</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            This model has no top-level numeric assignments. Edit the OpenSCAD source to introduce them.
          </p>
        </div>
        <Button size="sm" variant="subtle" onClick={onOpenCode}>
          Open code editor
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-0.5 pb-4">
      <div className="mb-2 flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/[0.06] px-2.5 py-2">
        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Live parameters. Sliders rewrite the source and recompile locally — no AI request is made.
        </p>
      </div>
      {parameters.map((parameter) => (
        <ParameterRow
          key={`${parameter.name}-${parameter.lineIndex}`}
          parameter={parameter}
          onCommit={(value) => onParameterChange(parameter, value)}
        />
      ))}
    </div>
  );
}
