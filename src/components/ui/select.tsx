import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';
import { cn } from '@/lib/utils';

export const Select = SelectPrimitive.Root;
export const SelectTrigger = SelectPrimitive.Trigger;
export const SelectContent = SelectPrimitive.Content;
export const SelectGroup = SelectPrimitive.Group;
export const SelectLabel = SelectPrimitive.Label;
export const SelectItem = SelectPrimitive.Item;
export const SelectSeparator = SelectPrimitive.Separator;
export const SelectValue = SelectPrimitive.Value;
export const SelectViewport = SelectPrimitive.Viewport;
export const SelectIcon = SelectPrimitive.Icon;

// Custom styled trigger with error state support
export const StyledSelectTrigger = forwardRef<
  ElementRef<typeof SelectPrimitive.Trigger>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & { error?: boolean }
>(({ className, error, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      'flex h-9 w-full items-center justify-between rounded-md border border-input/80 bg-black/20 px-3 py-2 text-[13px] text-foreground shadow-inner transition-all duration-150',
      'hover:border-input/90 hover:bg-black/25',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary/60',
      'disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-black/15',
      'data-[placeholder]:text-muted-foreground/70',
      'data-[placeholder]:italic',
      error ? 'border-destructive/50 focus-visible:border-destructive/60 focus-visible:ring-destructive/20' : '',
      className,
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon className="h-3.5 w-3.5 opacity-50 transition-transform duration-150" asChild>
      <ChevronDown className="h-3.5 w-3.5" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
StyledSelectTrigger.displayName = 'StyledSelectTrigger';

export const StyledSelectContent = forwardRef<
  ElementRef<typeof SelectPrimitive.Content>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = 'popper', ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      className={cn(
        'relative z-50 max-h-96 min-w-[8rem] overflow-hidden rounded-md border border-border/80 bg-background/95 backdrop-blur-xl text-popover-foreground shadow-lg animate-in fade-in-0 zoom-in-95',
        position === 'popper' &&
          'data-[side=bottom]:translate-y-1 data-[side=left]:translate-x-1 data-[side=right]:-translate-x-1 data-[side=top]:-translate-y-1',
        className,
      )}
      position={position}
      {...props}
    >
      <SelectPrimitive.Viewport className="p-1">
        {children}
      </SelectPrimitive.Viewport>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
));
StyledSelectContent.displayName = 'StyledSelectContent';

export const StyledSelectGroup = forwardRef<
  ElementRef<typeof SelectPrimitive.Group>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Group>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Group ref={ref} className={cn('flex flex-col', className)} {...props}>
    {children}
  </SelectPrimitive.Group>
));
StyledSelectGroup.displayName = 'StyledSelectGroup';

export const StyledSelectLabel = forwardRef<
  ElementRef<typeof SelectPrimitive.Label>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Label>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn('px-2 py-1.5 text-[11px] font-semibold text-muted-foreground', className)}
    {...props}
  >
    {children}
  </SelectPrimitive.Label>
));
StyledSelectLabel.displayName = 'StyledSelectLabel';

export const StyledSelectItem = forwardRef<
  ElementRef<typeof SelectPrimitive.Item>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Item> & { label?: string; description?: string; icon?: React.ReactNode }
>(({ className, label, description, icon, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex w-full cursor-default select-none items-center rounded-sm py-1.5 pl-8 pr-2 text-[12px] outline-none transition-colors',
      'focus:bg-primary/10 text-foreground',
      'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
      className,
    )}
    {...props}
  >
    <span className="absolute left-2 flex h-3.5 w-3.5 items-center justify-center">
      <SelectPrimitive.ItemIndicator>
        <Check className="h-3.5 w-3.5 text-primary" />
      </SelectPrimitive.ItemIndicator>
    </span>

    <div className="flex flex-col pl-2">
      {label && <span className="font-medium">{label}</span>}
      {children && !label && <span>{children}</span>}
      {description && <span className="text-[10px] text-muted-foreground">{description}</span>}
    </div>

    {icon && <span className="ml-auto flex h-3.5 w-3.5 items-center justify-center">{icon}</span>}
  </SelectPrimitive.Item>
));
StyledSelectItem.displayName = 'StyledSelectItem';

export const StyledSelectSeparator = forwardRef<
  ElementRef<typeof SelectPrimitive.Separator>,
  ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator ref={ref} className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />
));
StyledSelectSeparator.displayName = 'StyledSelectSeparator';