export function FieldWrapper({ id, label, required, error, helper, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      {label && (
        <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wide text-textSecondary">
          {label}
          {required && <span className="ml-1 text-danger">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : helper ? (
        <p className="text-xs text-textMuted">{helper}</p>
      ) : null}
    </div>
  );
}

const baseInputClasses =
  'w-full rounded-lg border bg-surface2 px-3 py-2 text-sm text-textPrimary placeholder:text-textMuted transition-colors focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-60';

export function Input({ id, label, required, error, helper, className = '', ...props }) {
  return (
    <FieldWrapper id={id} label={label} required={required} error={error} helper={helper}>
      <input
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${baseInputClasses} h-10 ${
          error ? 'border-danger' : 'border-border'
        } ${className}`}
        {...props}
      />
    </FieldWrapper>
  );
}

export function Select({ id, label, required, error, helper, className = '', children, ...props }) {
  return (
    <FieldWrapper id={id} label={label} required={required} error={error} helper={helper}>
      <select
        id={id}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${baseInputClasses} h-10 ${
          error ? 'border-danger' : 'border-border'
        } ${className}`}
        {...props}
      >
        {children}
      </select>
    </FieldWrapper>
  );
}

export function Textarea({ id, label, required, error, helper, rows = 3, className = '', ...props }) {
  return (
    <FieldWrapper id={id} label={label} required={required} error={error} helper={helper}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${baseInputClasses} py-2.5 ${
          error ? 'border-danger' : 'border-border'
        } ${className}`}
        {...props}
      />
    </FieldWrapper>
  );
}

export function Checkbox({ id, label, description, checked, onChange, disabled = false }) {
  return (
    <label
      htmlFor={id}
      className={`flex items-start gap-2.5 select-none ${
        disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
      }`}
    >
      <input
        id={id}
        type="checkbox"
        checked={Boolean(checked)}
        onChange={onChange}
        disabled={disabled}
        className="mt-0.5 h-4 w-4 rounded border-borderStrong bg-surface2 accent-accent"
      />
      <span className="flex flex-col">
        <span className="text-sm font-medium text-textPrimary">{label}</span>
        {description && <span className="text-xs text-textMuted">{description}</span>}
      </span>
    </label>
  );
}
