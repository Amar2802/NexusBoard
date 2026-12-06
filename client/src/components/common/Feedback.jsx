import { useEffect, useRef, useState } from 'react';

export function Avatar({ user, size = 'md' }) {
  const name = user?.name || '?';
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const sizeClass =
    size === 'sm'
      ? 'w-6 h-6 text-[10px]'
      : size === 'lg'
      ? 'w-10 h-10 text-sm'
      : 'w-8 h-8 text-xs';

  return (
    <span
      title={name}
      style={{ backgroundColor: user?.avatarColor || '#635BDB' }}
      className={`inline-flex items-center justify-center rounded-full font-semibold text-white shrink-0 select-none ${sizeClass}`}
    >
      {initials}
    </span>
  );
}

export function Skeleton({ className = 'h-4 w-full' }) {
  return <div className={`animate-pulse rounded-xl bg-border/50 ${className}`} />;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="neu-inset rounded-2xl p-8 text-center flex flex-col items-center justify-center gap-3">
      {Icon && (
        <div className="w-12 h-12 rounded-2xl neu-raised-sm flex items-center justify-center text-accent">
          <Icon className="w-6 h-6" />
        </div>
      )}
      <div>
        <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
        {description && <p className="text-xs text-text-secondary mt-1 max-w-sm">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function Tooltip({ text, children }) {
  return (
    <span className="relative group inline-flex items-center">
      {children}
      <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap neu-elevated text-text-primary z-40">
        {text}
      </span>
    </span>
  );
}

export function Dropdown({ trigger, children, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  return (
    <div className="relative inline-block" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger}</div>
      {open && (
        <div
          onClick={() => setOpen(false)}
          className={`absolute mt-2 min-w-[180px] neu-elevated rounded-xl p-1.5 z-40 ${
            align === 'left' ? 'left-0' : 'right-0'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
}
