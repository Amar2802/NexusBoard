export function Input({
  label,
  error,
  id,
  className = '',
  containerClassName = '',
  ...props
}) {
  const inputId = id || props.name;
  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={inputId} className="text-xs font-semibold text-text-secondary">
          {label}
        </label>
      )}
      <input
        id={inputId}
        className={`neu-inset w-full px-3.5 py-2.5 text-sm rounded-xl text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:ring-2 focus:ring-accent/40 transition-shadow ${
          error ? 'ring-2 ring-danger/60' : ''
        } ${className}`}
        {...props}
      />
      {error && <span className="text-xs text-danger font-medium">{error}</span>}
    </div>
  );
}

export function Textarea({
  label,
  error,
  id,
  rows = 3,
  className = '',
  containerClassName = '',
  ...props
}) {
  const inputId = id || props.name;
  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={inputId} className="text-xs font-semibold text-text-secondary">
          {label}
        </label>
      )}
      <textarea
        id={inputId}
        rows={rows}
        className={`neu-inset w-full px-3.5 py-2.5 text-sm rounded-xl text-text-primary placeholder:text-text-secondary/60 focus:outline-none focus:ring-2 focus:ring-accent/40 transition-shadow resize-y ${
          error ? 'ring-2 ring-danger/60' : ''
        } ${className}`}
        {...props}
      />
      {error && <span className="text-xs text-danger font-medium">{error}</span>}
    </div>
  );
}

export function Select({
  label,
  error,
  id,
  options = [],
  className = '',
  containerClassName = '',
  children,
  ...props
}) {
  const selectId = id || props.name;
  return (
    <div className={`flex flex-col gap-1.5 ${containerClassName}`}>
      {label && (
        <label htmlFor={selectId} className="text-xs font-semibold text-text-secondary">
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`neu-inset w-full px-3.5 py-2.5 text-sm rounded-xl text-text-primary bg-bg-secondary focus:outline-none focus:ring-2 focus:ring-accent/40 ${
          error ? 'ring-2 ring-danger/60' : ''
        } ${className}`}
        {...props}
      >
        {children ||
          options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
      </select>
      {error && <span className="text-xs text-danger font-medium">{error}</span>}
    </div>
  );
}
