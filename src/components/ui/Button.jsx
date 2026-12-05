import { Loader2 } from 'lucide-react';

const VARIANT_CLASSES = {
  primary:
    'bg-accent text-accentText hover:bg-accentHover border border-transparent shadow-sm',
  secondary:
    'bg-surface2 text-textPrimary hover:bg-surface3 border border-borderStrong',
  ghost:
    'bg-transparent text-textSecondary hover:bg-surface3 hover:text-textPrimary border border-transparent',
  danger:
    'bg-danger/15 text-danger hover:bg-danger hover:text-white border border-danger/40',
};

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-[10px] gap-2',
  lg: 'h-11 px-5 text-sm rounded-[10px] gap-2',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.primary
      } ${SIZE_CLASSES[size] || SIZE_CLASSES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />}
      <span>{children}</span>
    </button>
  );
}
