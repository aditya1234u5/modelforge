import { ArrowRight, Boxes, LayoutTemplate } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TEMPLATES, type CadTemplate } from '@/lib/templates';
import { cn } from '@/lib/utils';

const CATEGORY_VARIANT = {
  Enclosure: 'default',
  Mechanical: 'default',
  Fixture: 'default',
  Decorative: 'default',
  Aerospace: 'default',
} as const;

export interface TemplatesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (template: CadTemplate) => void;
}

export function TemplatesDialog({ open, onOpenChange, onSelect }: TemplatesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LayoutTemplate className="h-4 w-4 text-primary" />
            Templates
          </DialogTitle>
          <DialogDescription>
            Real parametric OpenSCAD — every dimension becomes a slider in the inspector.
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => onSelect(template)}
                className={cn(
                  'group flex h-full flex-col rounded-lg border border-border/70 bg-black/15 p-3 text-left transition-all',
                  'hover:-translate-y-0.5 hover:border-primary/35 hover:bg-primary/[0.04] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/60',
                )}
              >
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border/70 bg-white/[0.03] text-muted-foreground transition-colors group-hover:border-primary/30 group-hover:text-primary">
                    <Boxes className="h-4 w-4" />
                  </div>
                  <Badge variant={CATEGORY_VARIANT[template.category]}>{template.category}</Badge>
                </div>
                <p className="text-[13px] font-medium text-foreground">{template.name}</p>
                <p className="mt-1 flex-1 text-[11px] leading-relaxed text-muted-foreground">{template.description}</p>
                <span className="mt-2.5 inline-flex items-center gap-1 text-2xs font-medium text-primary opacity-0 transition-opacity group-hover:opacity-100">
                  Load template
                  <ArrowRight className="h-3 w-3" />
                </span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-2xs leading-relaxed text-muted-foreground/60">
            Templates are compiled locally with OpenSCAD WebAssembly. Loading one replaces the current model —
            save your work first if needed.
          </p>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
