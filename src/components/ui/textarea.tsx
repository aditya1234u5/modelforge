import { forwardRef, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(
          'flex w-full resize-none rounded-md border border-input/80 bg-black/20 px-3 py-2 text-[13px] leading-relaxed text-foreground shadow-inner transition-all duration-150',
          'placeholder:text-muted-foreground/70',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20 focus-visible:border-primary/60',
          'hover:border-input/90 hover:bg-black/25',
          'disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-black/15',
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = 'Textarea';

export const TextareaWithLabel = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string; error?: string; hint?: string; charLimit?: number }
>(({ className, label, error, hint, charLimit, id, ...props }, ref) => {
  const textareaId = id || label.toLowerCase().replace(/\s+/g, '-');
  const errorId = `${textareaId}-error`;
  const hintId = `${textareaId}-hint`;
  
  const describedBy = error ? errorId : hint ? hintId : undefined;
  
  return (
    <div className={cn('w-full', className)}>
      <div className="flex items-center justify-between mb-1.5">
        <label htmlFor={textareaId} className="block text-[11px] font-medium text-foreground/80">
          {label}
        </label>
        {charLimit && (
          <span className="text-[10px] text-muted-foreground/60 font-mono" aria-hidden="true">
            <span id={`${textareaId}-count`}>0</span>/{charLimit}
          </span>
        )}
      </div>
      <textarea
        ref={ref}
        id={textareaId}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={describedBy}
        maxLength={charLimit}
        onInput={(e) => {
          const countEl = document.getElementById(`${textareaId}-count`);
          if (countEl) countEl.textContent = e.currentTarget.value.length.toString();
        }}
        className={cn(
          'flex w-full resize-none rounded-md border border-input/80 bg-black/20 px-3 py-2 text-[13px] leading-relaxed text-foreground shadow-inner transition-all duration-150',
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
TextareaWithLabel.displayName = 'TextareaWithLabel';