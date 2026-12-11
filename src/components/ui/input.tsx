import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    return (
      <input
        ref={ref}
        className={cn(
          'flex h-9 w-full rounded-md border border-input/80 bg-black/20 px-3 text-[13px] text-foreground shadow-inner transition-all duration-150',
          'placeholder:text-muted-foreground/70',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary/60',
          'hover:border-input/90 hover:bg-black/25',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-black/15',
          'active:scale-[0.999]',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';

export const InputWithLabel = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }
>(({ className, label, error, hint, id, ...props }, ref) => {
  const inputId = id || label.toLowerCase().replace(/\s+/g, '-');
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  
  const describedBy = error ? errorId : hint ? hintId : undefined;
  
  return (
    <div className={cn('w-full', className)}>
      <label htmlFor={inputId} className="block text-[11px] font-medium text-foreground/80 mb-1.5">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={describedBy}
        className={cn(
          'flex h-9 w-full rounded-md border border-input/80 bg-black/20 px-3 text-[13px] text-foreground shadow-inner transition-all duration-150',
          'placeholder:text-muted-foreground/70',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary/60',
          'hover:border-input/90 hover:bg-black/25',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-black/15',
          error ? 'border-destructive/50 focus-visible:border-destructive/60 focus-visible:ring-destructive/20' : '',
          className,
        )}
        {...props}
      />
      {error && (
        <p id={errorId} className="mt-1.5 text-[11px] text-destructive-foreground/85" role="alert">
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="mt-1.5 text-[11px] text-muted-foreground/60">
          {hint}
        </p>
      )}
    </div>
  );
});
InputWithLabel.displayName = 'InputWithLabel';