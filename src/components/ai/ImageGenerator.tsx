import { useState, useCallback, useEffect } from 'react';
import { 
  Sparkles, 
  Image, 
  Loader2, 
  AlertCircle,
  Download,
  GalleryHorizontal,
  Settings,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { useGenerateImage, useGenerateImageSync, useJobProgress, useMediaModels, getDefaultImageOptions, getQualityTiers, getAspectRatios } from '@/hooks/useMediaJobs';
import type { ImageGenerationOptions } from '@/types';

interface ImageGeneratorProps {
  projectId?: string;
  onImagesGenerated?: (urls: string[]) => void;
  className?: string;
}

export function ImageGenerator({ projectId, onImagesGenerated, className }: ImageGeneratorProps) {
  const [prompt, setPrompt] = useState('');
  const [options, setOptions] = useState<ImageGenerationOptions>(getDefaultImageOptions());
  const [generatedUrls, setGeneratedUrls] = useState<string[]>([]);
  const [currentJobId, setCurrentJobId] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  
  const { generate, loading: generateLoading, error: generateError } = useGenerateImage();
  const { generate: generateSync, loading: syncLoading, error: syncError } = useGenerateImageSync();
  const { progress, connected } = useJobProgress(currentJobId);
  const { models } = useMediaModels();

  const qualityTiers = getQualityTiers(models);
  const aspectRatios = getAspectRatios(models);
  const isAsync = options.quality !== 'fast';

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim() || (generateLoading || syncLoading)) return;

    setGeneratedUrls([]);
    setCurrentJobId(null);

    try {
      if (isAsync) {
        const jobId = await generate(prompt, options, projectId);
        setCurrentJobId(jobId);
      } else {
        const urls = await generateSync(prompt, options);
        setGeneratedUrls(urls);
        onImagesGenerated?.(urls);
      }
    } catch (err) {
      console.error('Generation failed:', err);
    }
  }, [prompt, options, projectId, isAsync, generate, generateSync, generateLoading, syncLoading, onImagesGenerated]);

  // Update generated URLs when job completes
  useEffect(() => {
    if (progress?.stage === 'complete' && progress.resultUrls?.length) {
      setGeneratedUrls(progress.resultUrls);
      setCurrentJobId(null);
      onImagesGenerated?.(progress.resultUrls);
    }
  }, [progress, onImagesGenerated]);

  const error = generateError || syncError;

  const cardClass = 'rounded-xl border border-border/70 bg-panel/50 p-4';

  return (
    <div className={cn('space-y-4', className)}>
      {/* Prompt Input */}
      <div className={cardClass}>
        <div className="flex items-start gap-3">
          <div className="flex-shrink-0 mt-0.5">
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 space-y-3">
            <Label htmlFor="img-prompt" className="text-sm font-medium">
              Describe the image to generate
            </Label>
            <textarea
              id="img-prompt"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="A detailed technical illustration of a mechanical gear assembly, exploded view, clean lines, white background..."
              rows={3}
              className="w-full min-h-[72px] p-3 rounded-lg border border-border/70 bg-background text-foreground placeholder:text-muted-foreground/60 resize-none focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
              disabled={generateLoading || syncLoading}
            />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">
                {prompt.length}/2000 characters
              </span>
              <Button
                onClick={handleGenerate}
                disabled={!prompt.trim() || generateLoading || syncLoading}
                className="gap-2"
              >
                {(generateLoading || syncLoading) && <Loader2 className="h-4 w-4 animate-spin" />}
                <Sparkles className="h-4 w-4" />
                {isAsync ? 'Generate (Async)' : 'Generate (Fast)'}
              </Button>
            </div>
          </div>
        </div>

        {/* Error Display */}
        {error && (
          <div className="mt-3 p-3 rounded-lg border border-destructive/40 bg-destructive/10 flex items-start gap-2 text-sm text-destructive-foreground">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Settings */}
      <div className={cn(cardClass, 'space-y-4')}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-muted-foreground" />
            <h3 className="font-medium">Generation Settings</h3>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="gap-1"
          >
            {showAdvanced ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showAdvanced ? 'Hide' : 'Show'} Advanced
          </Button>
        </div>

        {/* Basic Settings (Always Visible) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Quality Tier */}
          <div>
            <Label className="block text-sm font-medium mb-1.5">Quality Tier</Label>
            <Select value={options.quality} onValueChange={(v) => setOptions(o => ({ ...o, quality: v as any }))}>
              <SelectTrigger>
                <SelectValue placeholder="Select quality" />
              </SelectTrigger>
              <SelectContent>
                {qualityTiers.map(tier => (
                  <SelectItem key={tier.id} value={tier.id}>
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{tier.name}</span>
                        <span className="text-xs text-muted-foreground">{tier.description}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-muted-foreground">
                        <span>{tier.async ? '⏳ Async' : '⚡ Sync'}</span>
                        <span>Cost: {tier.cost}</span>
                        <span>{tier.steps} steps</span>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Aspect Ratio */}
          <div>
            <Label className="block text-sm font-medium mb-1.5">Aspect Ratio</Label>
            <Select value={options.aspectRatio} onValueChange={(v) => setOptions(o => ({ ...o, aspectRatio: v as any }))}>
              <SelectTrigger>
                <SelectValue placeholder="Select ratio" />
              </SelectTrigger>
              <SelectContent>
                {aspectRatios.map(ratio => (
                  <SelectItem key={ratio.id} value={ratio.id}>
                    <div className="flex items-center justify-between">
                      <span>{ratio.name}</span>
                      <span className="text-xs text-muted-foreground">{ratio.size}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Count */}
          <div>
            <Label className="block text-sm font-medium mb-1.5">Images</Label>
            <Select value={options.count.toString()} onValueChange={(v) => setOptions(o => ({ ...o, count: Number(v) }))}>
              <SelectTrigger>
                <SelectValue placeholder="Count" />
              </SelectTrigger>
              <SelectContent>
                {[1, 2, 3, 4].map(n => (
                  <SelectItem key={n} value={n.toString()}>{n} image{n > 1 ? 's' : ''}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Advanced Settings */}
        {showAdvanced && (
          <div className="border-t border-border/50 pt-4 space-y-4" style={{ animation: 'slideDown 0.2s ease-out' }}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Seed */}
              <div>
                <Label className="block text-sm font-medium mb-1.5">
                  Seed <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  type="number"
                  placeholder="Random"
                  value={options.seed?.toString() || ''}
                  onChange={(e) => setOptions(o => ({ ...o, seed: e.target.value ? Number(e.target.value) : undefined }))}
                  min={0}
                  max={2147483647}
                />
              </div>

              {/* Guidance Scale */}
              <div>
                <Label className="block text-sm font-medium mb-1.5">
                  Guidance Scale <span className="text-muted-foreground">({options.guidanceScale ?? 'auto'})</span>
                </Label>
                <Slider
                  value={[options.guidanceScale ?? 0]}
                  onValueChange={([v]) => setOptions(o => ({ ...o, guidanceScale: v > 0 ? v : undefined }))}
                  max={20}
                  step={0.5}
                  min={0}
                />
              </div>

              {/* Inference Steps */}
              <div>
                <Label className="block text-sm font-medium mb-1.5">
                  Inference Steps <span className="text-muted-foreground">({options.numInferenceSteps ?? 'auto'})</span>
                </Label>
                <Slider
                  value={[options.numInferenceSteps ?? 0]}
                  onValueChange={([v]) => setOptions(o => ({ ...o, numInferenceSteps: v > 0 ? v : undefined }))}
                  max={100}
                  step={1}
                  min={0}
                />
              </div>

              {/* Safety Checker */}
              <div className="flex items-center gap-2">
                <Switch
                  checked={options.safetyChecker ?? true}
                  onCheckedChange={(v) => setOptions(o => ({ ...o, safetyChecker: v }))}
                />
                <Label className="cursor-pointer text-sm">
                  Safety Checker
                </Label>
              </div>
            </div>
          </div>
        )}

        {/* Model Info */}
        <div className="text-xs text-muted-foreground grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 rounded-lg bg-muted/30">
          <div>
            <span className="font-medium">Model:</span> {qualityTiers.find(t => t.id === options.quality)?.model || 'flux-pro/v1.1'}
          </div>
          <div>
            <span className="font-medium">Mode:</span> {isAsync ? 'Async (SSE progress)' : 'Synchronous'}
          </div>
          <div>
            <span className="font-medium">Steps:</span> {qualityTiers.find(t => t.id === options.quality)?.steps || 'auto'}
          </div>
        </div>
      </div>

      {/* Progress Display */}
      {currentJobId && (
        <div className={cn(cardClass, 'border-primary/20 bg-primary/5')}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              <span className="font-medium">Generating...</span>
              <span className="text-xs text-muted-foreground px-2 py-0.5 rounded bg-muted">{progress?.stage || 'queued'}</span>
            </div>
            {connected && <span className="text-xs text-emerald-500 flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Live</span>}
          </div>

          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-300"
              style={{ width: `${progress?.progress || 0}%` }}
            />
          </div>
          <p className="text-sm text-muted-foreground text-center">
            {progress?.message || 'Waiting in queue...'}
            {progress?.progress && ` (${progress.progress}%)`}
          </p>
        </div>
      )}

      {/* Generated Images */}
      {generatedUrls.length > 0 && (
        <div className={cn(cardClass, 'space-y-4')}>
          <div className="flex items-center justify-between">
            <h3 className="font-medium flex items-center gap-2">
              <GalleryHorizontal className="h-4 w-4" />
              Generated Images ({generatedUrls.length})
            </h3>
            <Button variant="ghost" size="sm" onClick={() => setGeneratedUrls([])}>
              <X className="h-3.5 w-3.5" />
              Clear
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {generatedUrls.map((url, idx) => (
              <div key={idx} className="group relative aspect-square rounded-lg overflow-hidden border border-border/50">
                <img
                  src={url}
                  alt={`Generated image ${idx + 1}`}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="bg-white/10 hover:bg-white/20 text-white"
                    onClick={() => window.open(url, '_blank')}
                    aria-label="Open in new tab"
                  >
                    <Image className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="bg-white/10 hover:bg-white/20 text-white"
                    onClick={() => {
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `modelforge-generated-${Date.now()}-${idx}.png`;
                      a.click();
                    }}
                    aria-label="Download"
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}