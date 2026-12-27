import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { CadParameter } from '@/types';

function groupParameters(parameters: CadParameter[]) {
  const groups = new Map<string, CadParameter[]>();
  for (const parameter of parameters) {
    const label = parameter.group ?? 'Parameters';
    groups.set(label, [...(groups.get(label) ?? []), parameter]);
  }
  return [...groups].map(([label, items]) => ({ label, parameters: items }));
}

interface ParameterPanelProps {
  parameters: CadParameter[];
  onParameterChange: (parameter: CadParameter, value: number | string) => void;
  onOpenCode: () => void;
}

export function ParameterPanel({ parameters, onParameterChange, onOpenCode }: ParameterPanelProps) {
  const groups = groupParameters(parameters);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  if (parameters.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-6 py-10 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/70 bg-white/[0.03]">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 text-muted-foreground">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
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
    <div className="space-y-3 pb-4">
      <div className="mb-2 flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/[0.06] px-2.5 py-2">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 h-3 w-3 shrink-0 text-primary">
          <polyline points="10 15 15 20 20 10"/><path d="M4 17c.5 0 .9.4.8 1a3 3 0 0 1-1.9 2.6 3 3 0 0 1-4.2 0 3 3 0 0 1-.8-2.6c0-.5-.4-.8-.9-.8"/>
        </svg>
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Live parameters. Sliders rewrite the source and recompile locally — no AI request is made.
        </p>
      </div>
      {groups.map((group) => {
        const isExpanded = !collapsed[group.label];
        return (
          <div
            key={group.label}
            className="group rounded-lg border border-transparent px-1 py-1.5 transition-colors hover:border-border/60 hover:bg-white/[0.015]"
          >
            <button
              type="button"
              onClick={() => setCollapsed((prev) => ({ ...prev, [group.label]: !prev[group.label] }))}
              className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.02]"
              aria-expanded={isExpanded}
            >
              <div className="flex items-center gap-1.5 text-muted-foreground/80">
                <span className="text-muted-foreground/50 transition-transform duration-150" style={{ transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)' }}>
                  <ChevronDown className="h-3 w-3" />
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="text-sm font-medium text-foreground">{group.label}</span>
                  <span className="text-[10px] text-muted-foreground/60">({group.parameters.length})</span>
                </span>
              </div>
            </button>
            {isExpanded && (
              <div className="mt-1.5 space-y-1.5 pl-6 border-l border-border/30">
                {group.parameters.map((parameter) => (
                  <div key={`${parameter.name}-${parameter.lineIndex}`} className="px-1 py-1.5">
                    <label
                      htmlFor={`param-${parameter.name}`}
                      className="block truncate text-[11.5px] text-foreground/80"
                      title={parameter.comment ?? parameter.name}
                    >
                      {parameter.label}
                    </label>
                    {parameter.kind === 'boolean' ? (
                      <input
                        id={`param-${parameter.name}`}
                        type="checkbox"
                        checked={parameter.value === 1}
                        onChange={(event) => onParameterChange(parameter, event.target.checked ? 1 : 0)}
                        className="mt-1 h-4 w-4 accent-primary"
                      />
                    ) : parameter.kind === 'select' ? (
                      <select
                        id={`param-${parameter.name}`}
                        value={parameter.raw}
                        onChange={(event) => onParameterChange(parameter, event.target.value)}
                        className="mt-1 h-7 w-full rounded border border-border/70 bg-background px-1.5 text-[11px] text-foreground"
                      >
                        {parameter.options?.map((option) => (
                          <option key={option.raw} value={option.raw}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="mt-1 flex items-center gap-2">
                        <input
                          type="range"
                          aria-label={parameter.label}
                          min={parameter.min}
                          max={parameter.max}
                          step={parameter.step}
                          value={parameter.value}
                          onChange={(event) => onParameterChange(parameter, Number(event.target.value))}
                          className="min-w-0 flex-1 accent-primary"
                        />
                        <input
                          id={`param-${parameter.name}`}
                          type="number"
                          step={parameter.step}
                          value={parameter.value}
                          onChange={(event) => {
                            if (event.target.value !== '') onParameterChange(parameter, Number(event.target.value));
                          }}
                          className="h-6 w-[64px] rounded border border-border/70 bg-background px-1.5 text-right font-mono text-[11px] text-foreground"
                        />
                        <span className="w-5 text-2xs text-muted-foreground">{parameter.unit}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}