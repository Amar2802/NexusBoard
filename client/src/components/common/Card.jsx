export function RaisedCard({ children, className = '', onClick, ...props }) {
  return (
    <div
      onClick={onClick}
      className={`neu-raised rounded-2xl p-5 ${
        onClick ? 'cursor-pointer hover:translate-y-[-1px] transition-transform' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function InsetCard({ children, className = '', ...props }) {
  return (
    <div className={`neu-inset rounded-2xl p-4 ${className}`} {...props}>
      {children}
    </div>
  );
}
