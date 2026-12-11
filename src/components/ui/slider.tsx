import * as SliderPrimitive from '@radix-ui/react-slider';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';
import { cn } from '@/lib/utils';

export const Slider = forwardRef<
  ElementRef<typeof SliderPrimitive.Root>,
  ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn('relative flex w-full touch-none select-none items-center py-2', className)}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-white/[0.08]">
      <SliderPrimitive.Range className="absolute h-full bg-gradient-to-r from-primary/70 to-primary" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border-2 border-primary bg-background shadow-[0_0_0_4px_hsl(var(--primary)/0.15)] transition-all duration-150 hover:scale-110 hover:border-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:pointer-events-none disabled:opacity-50 active:scale-95" />
  </SliderPrimitive.Root>
));
Slider.displayName = 'Slider';

export const SliderWithLabel = forwardRef<
  ElementRef<typeof SliderPrimitive.Root>,
  ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
    label: string;
    valueLabel?: string;
    unit?: string;
  }
>(({ className, label, valueLabel, unit, ...props }, ref) => (
  <div className={cn('w-full', className)}>
    <div className="flex items-center justify-between mb-1.5">
      <label className="text-[11px] font-medium text-foreground/80">{label}</label>
      {valueLabel && (
        <span className="text-[11px] font-mono text-primary/90 font-medium">
          {valueLabel}{unit ? ` <span className="font-sans text-muted-foreground/60">{unit}</span>` : ''}
        </span>
      )}
    </div>
    <SliderPrimitive.Root
      ref={ref}
      className="relative flex w-full touch-none select-none items-center"
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-white/[0.08]">
        <SliderPrimitive.Range className="absolute h-full bg-gradient-to-r from-primary/70 to-primary" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="block h-4 w-4 rounded-full border-2 border-primary bg-background shadow-[0_0_0_4px_hsl(var(--primary)/0.15)] transition-all duration-150 hover:scale-110 hover:border-primary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:pointer-events-none disabled:opacity-50 active:scale-95" />
    </SliderPrimitive.Root>
  </div>
));
SliderWithLabel.displayName = 'SliderWithLabel';