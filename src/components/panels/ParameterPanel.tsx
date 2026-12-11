import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import type { CadParameter } from '@/types';
import { formatNumber } from '@/lib/utils';

interface ParameterGroup {
  label: string;
  icon: React.ReactNode;
  parameters: CadParameter[];
}

function groupParameters(parameters: CadParameter[]): ParameterGroup[] {
  const groups: Record<string, CadParameter[]> = {
    'Planform': [],
    'Airfoil': [],
    'Spars': [],
    'Lightening Holes': [],
    'Other': [],
  };

  parameters.forEach((param) => {
    const name = param.name.toLowerCase();
    const comment = (param.comment ?? '').toLowerCase();

    if (
      name.includes('root') || name.includes('tip') || name.includes('chord') ||
      name.includes('span') || name.includes('sweep') || name.includes('sweep_angle') ||
      comment.includes('root') || comment.includes('tip') || comment.includes('chord') ||
      comment.includes('span') || comment.includes('sweep')
    ) {
      groups['Planform'].push(param);
    } else if (
      name.includes('naca') || name.includes('camber') || name.includes('thickness') ||
      name.includes('airfoil') || name.includes('profile') ||
      comment.includes('naca') || comment.includes('camber') || comment.includes('airfoil') ||
      comment.includes('profile')
    ) {
      groups['Airfoil'].push(param);
    } else if (
      name.includes('spar') || name.includes('strut') ||
      comment.includes('spar') || comment.includes('strut')
    ) {
      groups['Spars'].push(param);
    } else if (
      name.includes('hole') || name.includes('lightening') ||
      comment.includes('hole') || comment.includes('lightening')
    ) {
      groups['Lightening Holes'].push(param);
    } else {
      groups['Other'].push(param);
    }
  });

  const groupIcons: Record<string, React.ReactNode> = {
    'Planform': (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
        <polyline points="9 22 9 12 15 12 15 22"/>
      </svg>
    ),
    'Airfoil': (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
        <path d="M3 12c5-5 14-5 17 0"/>
        <path d="M3 12c5 5 14 5 17 0"/>
      </svg>
    ),
    'Spars': (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
        <line x1="12" y1="3" x2="12" y2="21"/>
        <line x1="5" y1="12" x2="19" y2="12"/>
      </svg>
    ),
    'Lightening Holes': (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
        <circle cx="12" cy="12" r="10"/>
        <circle cx="12" cy="12" r="5"/>
      </svg>
    ),
    'Other': (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
        <rect x="3" y="3" width="18" height="18" rx="2"/>
      </svg>
    ),
  };

  return Object.entries(groups)
    .filter(([, params]) => params.length > 0)
    .map(([label, params]) => ({
      label,
      icon: groupIcons[label] || groupIcons.Other,
      parameters: params,
    }));
}

interface ParameterPanelProps {
  parameters: CadParameter[];
  onParameterChange: (parameter: CadParameter, value: number) => void;
  onOpenCode: () => void;
}

export function ParameterPanel({ parameters, onParameterChange, onOpenCode }: ParameterPanelProps) {
  const groups = groupParameters(parameters);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    Object.fromEntries(groupParameters(parameters).map((g) => [g.label, true]))
  );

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
        const isExpanded = expandedGroups[group.label];
        return (
          <div
            key={group.label}
            className="group rounded-lg border border-transparent px-1 py-1.5 transition-colors hover:border-border/60 hover:bg-white/[0.015]"
          >
            <button
              type="button"
              onClick={() => setExpandedGroups((prev) => ({ ...prev, [group.label]: !prev[group.label] }))}
              className="flex w-full items-center gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-white/[0.02]"
              aria-expanded={isExpanded}
            >
              <div className="flex items-center gap-1.5 text-muted-foreground/80">
                <span className="text-muted-foreground/50 transition-transform duration-150" style={{ transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)' }}>
                  <ChevronDown className="h-3 w-3" />
                </span>
                <span className="flex items-center gap-1.5">
                  {group.icon}
                  <span className="text-sm font-medium text-foreground">{group.label}</span>
                  <span className="text-[10px] text-muted-foreground/60">({group.parameters.length})</span>
                </span>
              </div>
            </button>
            {isExpanded && (
              <div className="mt-1.5 space-y-1.5 pl-6 border-l border-border/30">
                {group.parameters.map((parameter) => (
                  <div
                    key={`${parameter.name}-${parameter.lineIndex}`}
                    className="rounded-lg border border-transparent px-1 py-1.5 transition-colors hover:border-border/60 hover:bg-white/[0.015]"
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
            )}
          </div>
        );
      })}
    </div>
  );
}