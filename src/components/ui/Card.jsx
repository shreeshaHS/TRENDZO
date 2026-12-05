export function Card({ title, subtitle, action, children, className = '', padding = 'p-5' }) {
  return (
    <section className={`rounded-xl border border-border bg-surface1 ${className}`}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            {title && <h2 className="text-base font-semibold text-textPrimary">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-textMuted">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      <div className={padding}>{children}</div>
    </section>
  );
}

export function MetricCard({ label, value, hint, icon: Icon, tone = 'default' }) {
  const iconTone =
    tone === 'accent'
      ? 'bg-accentSoft text-accent'
      : tone === 'warning'
      ? 'bg-warning/15 text-warning'
      : tone === 'success'
      ? 'bg-success/15 text-success'
      : 'bg-surface2 text-textSecondary';

  return (
    <div className="rounded-xl border border-border bg-surface1 p-4 transition-colors hover:border-borderStrong">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-textMuted">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-textPrimary">
            {value}
          </p>
          {hint && <p className="mt-1 text-xs text-textSecondary">{hint}</p>}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 items-center justify-center rounded-lg ${iconTone}`}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </div>
        )}
      </div>
    </div>
  );
}
