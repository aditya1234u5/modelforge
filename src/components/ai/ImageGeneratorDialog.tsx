import { Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ImageGenerator } from '@/components/ai/ImageGenerator';

export interface ImageGeneratorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImagesGenerated?: (urls: string[]) => void;
  projectId?: string;
}

export function ImageGeneratorDialog({ open, onOpenChange, onImagesGenerated, projectId }: ImageGeneratorDialogProps) {
  const handleImagesGenerated = (urls: string[]) => {
    onImagesGenerated?.(urls);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
    >
      <DialogContent className="max-w-4xl max-h-[90vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            AI Image Generation
            <span className="ml-auto text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
              FAL.ai Flux
            </span>
          </DialogTitle>
          <DialogDescription>
            Generate reference images using Flux models. Choose Fast for instant results or Quality/Ultra for async generation with progress.
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="p-0 max-h-[70vh] overflow-auto">
          <ImageGenerator
            projectId={projectId}
            onImagesGenerated={handleImagesGenerated}
            className="p-4"
          />
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={false}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}