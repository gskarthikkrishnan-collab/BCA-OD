import { forwardRef, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

interface BaseFieldProps {
  label: string;
  error?: string;
  hint?: string;
}

const baseInputClasses =
  'min-h-[44px] w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-inset)] px-3.5 py-2.5 text-base sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] transition-colors focus:border-[var(--border-strong)] focus:bg-[var(--bg-card)] focus:outline-none disabled:opacity-60';

export const FormInput = forwardRef<
  HTMLInputElement,
  BaseFieldProps & InputHTMLAttributes<HTMLInputElement>
>(({ label, error, hint, className, id, ...props }, ref) => {
  const inputId = id ?? label.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
        {hint && <span className="text-[11px] text-[var(--text-tertiary)]">{hint}</span>}
      </div>
      <input
        ref={ref}
        id={inputId}
        className={cn(
          baseInputClasses,
          error && 'border-[var(--status-rejected-border)] focus:border-[var(--status-rejected)]',
          className,
        )}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error && <p className="text-xs text-[var(--status-rejected)]">{error}</p>}
    </div>
  );
});
FormInput.displayName = 'FormInput';

export const FormTextarea = forwardRef<
  HTMLTextAreaElement,
  BaseFieldProps & TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ label, error, hint, className, id, rows = 3, ...props }, ref) => {
  const inputId = id ?? label.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
        {hint && <span className="text-[11px] text-[var(--text-tertiary)]">{hint}</span>}
      </div>
      <textarea
        ref={ref}
        id={inputId}
        rows={rows}
        className={cn(
          baseInputClasses,
          'resize-none leading-relaxed',
          error && 'border-[var(--status-rejected-border)] focus:border-[var(--status-rejected)]',
          className,
        )}
        aria-invalid={Boolean(error)}
        {...props}
      />
      {error && <p className="text-xs text-[var(--status-rejected)]">{error}</p>}
    </div>
  );
});
FormTextarea.displayName = 'FormTextarea';

export const FormSelect = forwardRef<
  HTMLSelectElement,
  BaseFieldProps & SelectHTMLAttributes<HTMLSelectElement>
>(({ label, error, hint, className, id, children, ...props }, ref) => {
  const inputId = id ?? label.toLowerCase().replace(/\s+/g, '-');
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
        {hint && <span className="text-[11px] text-[var(--text-tertiary)]">{hint}</span>}
      </div>
      <select
        ref={ref}
        id={inputId}
        className={cn(
          baseInputClasses,
          'cursor-pointer',
          error && 'border-[var(--status-rejected-border)]',
          className,
        )}
        aria-invalid={Boolean(error)}
        {...props}
      >
        {children}
      </select>
      {error && <p className="text-xs text-[var(--status-rejected)]">{error}</p>}
    </div>
  );
});
FormSelect.displayName = 'FormSelect';
