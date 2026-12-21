export default function GlassCard({ title, subtitle, action, children, className = '', bodyClassName = 'card-body' }) {
  return (
    <section className={`glass ${className}`}>
      {(title || action) && (
        <header className="card-head">
          <h3>{title}{subtitle != null && <small>{subtitle}</small>}</h3>
          {action}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
