import { AlertTriangle, ImagePlus, Loader2, Sparkles, UploadCloud, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import type { GenerateResult } from '@/types';
import { cn } from '@/lib/utils';

const MAX_BYTES = 6 * 1024 * 1024;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];

export interface ImageToCadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGenerated: (result: GenerateResult) => void;
}

export function ImageToCadDialog({ open, onOpenChange, onGenerated }: ImageToCadDialogProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [guidance, setGuidance] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const reset = (): void => {
    setPreview(null);
    setFileName('');
    setGuidance('');
    setError(null);
    setBusy(false);
  };

  const readFile = (file: File | undefined): void => {
    setError(null);
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) {
      setError('Use a PNG, JPEG, WebP or GIF image.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('That image is larger than 6 MB. Resize it first.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPreview(typeof reader.result === 'string' ? reader.result : null);
      setFileName(file.name);
    };
    reader.onerror = () => setError('Could not read that file.');
    reader.readAsDataURL(file);
  };

  const analyze = async (): Promise<void> => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const result = await api.analyzeImage(preview, guidance.trim());
      onGenerated(result);
      onOpenChange(false);
      reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Image analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) reset();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImagePlus className="h-4 w-4 text-primary" />
            Image to CAD
          </DialogTitle>
          <DialogDescription>
            A vision model estimates the geometry, then writes parametric OpenSCAD you can refine.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-3">
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED.join(',')}
            className="hidden"
            onChange={(event) => readFile(event.target.files?.[0])}
          />

          {preview ? (
            <div className="relative overflow-hidden rounded-lg border border-border/70 bg-black/30">
              <img src={preview} alt="Reference upload" className="max-h-64 w-full object-contain" />
              <div className="flex items-center justify-between gap-2 border-t border-border/60 px-2.5 py-1.5">
                <span className="truncate text-2xs text-muted-foreground">{fileName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setPreview(null);
                    setFileName('');
                    if (inputRef.current) inputRef.current.value = '';
                  }}
                  className="rounded p-0.5 text-muted-foreground hover:text-foreground"
                  aria-label="Remove image"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                readFile(event.dataTransfer.files?.[0]);
              }}
              className={cn(
                'flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed py-10 transition-colors',
                dragging ? 'border-primary/60 bg-primary/[0.06]' : 'border-border bg-black/15 hover:border-border/90 hover:bg-white/[0.02]',
              )}
            >
              <UploadCloud className={cn('h-6 w-6', dragging ? 'text-primary' : 'text-muted-foreground/60')} />
              <span className="text-[13px] font-medium text-foreground">Drop a reference image</span>
              <span className="text-2xs text-muted-foreground">PNG, JPEG, WebP or GIF · up to 6 MB</span>
            </button>
          )}

          <div className="space-y-1.5">
            <label htmlFor="image-guidance" className="text-[11px] font-medium text-muted-foreground">
              Optional guidance
            </label>
            <Textarea
              id="image-guidance"
              rows={2}
              value={guidance}
              onChange={(event) => setGuidance(event.target.value)}
              placeholder="e.g. it is a wall bracket, roughly 120 mm wide, holes for M4 bolts"
              className="min-h-[58px] text-xs"
            />
          </div>

          <div className="flex items-start gap-2 rounded-md border border-warning/25 bg-warning/[0.05] px-2.5 py-2">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              A single image cannot reveal hidden geometry, internal features or true scale. Expect an approximation:
              check every dimension before manufacturing.
            </p>
          </div>

          {error && (
            <p className="rounded-md border border-destructive/35 bg-destructive/[0.07] px-2.5 py-2 text-[11px] leading-relaxed text-destructive-foreground/85">
              {error}
            </p>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void analyze()} disabled={!preview || busy}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            {busy ? 'Analysing image…' : 'Reconstruct model'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
