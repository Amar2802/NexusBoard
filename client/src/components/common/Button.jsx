import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-accent text-white hover:opacity-95 shadow-sm border border-transparent',
  secondary:
    'neu-raised-sm text-text-primary hover:text-accent',
  blue:
    'bg-accent-secondary text-white hover:opacity-95 shadow-sm border border-transparent',
  danger:
    'bg-danger text-white hover:opacity-95 shadow-sm border border-transparent',
  ghost:
    'bg-transparent text-text-secondary hover:text-text-primary hover:bg-bg-secondary border border-transparent',
};

const SIZES = {
  sm: 'px-3 py-1.5 text-xs rounded-lg gap-1.5',
  md: 'px-4 py-2 text-sm rounded-xl gap-2',
  lg: 'px-5 py-2.5 text-sm rounded-xl gap-2',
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
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`neu-btn inline-flex items-center justify-center font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

export function IconButton({
  children,
  label,
  variant = 'secondary',
  size = 'md',
  className = '',
  ...props
}) {
  const sizeCls = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-9 h-9 rounded-xl';
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`neu-btn inline-flex items-center justify-center cursor-pointer disabled:opacity-50 ${
        variant === 'ghost'
          ? 'text-text-secondary hover:text-text-primary hover:bg-bg-secondary'
          : 'neu-raised-sm text-text-secondary hover:text-text-primary'
      } ${sizeCls} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
