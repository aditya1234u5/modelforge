// @ts-nocheck
import { SlidersHorizontal } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { CadParameter } from '@/types';
import { formatNumber } from '@/lib/utils';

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
        <svg className="mt-0.5 h-3 w-3 shrink-0 text-primary" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="10 15 15 20 20 10" /><path d="M4 17c.5 0 .9.4.8 1a3 3 0 0 1-1.9 2.6 3 3 0 0 1-4.2 0 3 3 0 0 1-.8-2.6c0-.5-.4-.8-.9-.8" /></svg>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Live parameters. Sliders rewrite the source and recompile locally — no AI request is made.
        </p>
      </div>
      {parameters.map((parameter) => (
        <div
          key={`${parameter.name}-${parameter.lineIndex}`}
          className="group rounded-lg border border-transparent px-1 py-1.5 transition-colors hover:border-border/60 hover:bg-white/[0.015]"
        >
          <div
            className="relative flex w-full touch-none select-none items-center"
            style={{ height: '1.5rem' }}
          >
            <div className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-white/[0.08]">
              <div
                className="absolute h-full bg-gradient-to-r from-primary/70 to-primary transition-all duration-150"
                style={{
                  width: `${((parameter.value - parameter.min) / (parameter.max - parameter.min)) * 100}%`,
                }}
              />
            </div>
            <div
              className="block h-4 w-4 rounded-full border-2 border-primary bg-background shadow-[0_0_0_4px_hsl(var(--primary)/0.15)] transition-all duration-150 hover:scale-110 hover:border-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              style={{
                left: `${((parameter.value - parameter.min) / (parameter.max - parameter.min)) * 100}%`,
                transform: 'translateX(-50%)',
              }}
            />
          </div>
          <div className="flex items-center justify-between mt-1">
            <div className="flex items-center gap-1">
              <label className="min-w-0 flex-1 cursor-default truncate text-[11.5px] text-foreground/80" title={parameter.comment ?? parameter.name}>
                {parameter.label}
              </label>
              <input
                id={`param-${parameter.name}`}
                aria-label={parameter.label}
                type="number"
                inputMode="decimal"
                value={Number.isFinite(parameter.value) ? parameter.value : ''}
                min={parameter.min}
                max={parameter.max}
                step={parameter.step}
                onChange={(event) => {
                  const parsed = Number(event.target.value);
                  if (!Number.isNaN(parsed)) {
                    onParameterChange(parameter, parsed);
                  }
                }}
                onBlur={(event) => onParameterChange(parameter, Number(event.target.value))}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    onParameterChange(parameter, Number(event.currentTarget.value));
                    event.currentTarget.blur();
                  }
                }}
                className="h-6 w-[58px] rounded border border-border/70 bg-black/30 px-1.5 text-right font-mono text-[11px] text-foreground outline-none transition-colors focus:border-primary/60 focus:ring-1 focus:ring-primary/20 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
              />
              <span className="w-4 text-2xs text-muted-foreground">{parameter.unit || 'mm'}</span>
            </div>
            <div className="flex justify-between font-mono text-[9.5px] text-muted-foreground/45">
              <span>{formatNumber(parameter.min)}</span>
              <span>{formatNumber(parameter.max)}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}