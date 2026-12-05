import { ChevronRight } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

export function PageHeader({ title, subtitle, breadcrumbs = [], actions }) {
  const { pathname } = useLocation();
  const isStaff = pathname.startsWith('/staff');
  const rootTo = isStaff ? '/staff' : '/admin';
  const rootLabel = isStaff ? 'Staff' : 'Admin';

  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1.5 flex items-center gap-1.5 text-xs text-textMuted">
            <Link to={rootTo} className="hover:text-textPrimary">
              {rootLabel}
            </Link>
            {breadcrumbs.map((crumb, idx) => (
              <span key={idx} className="inline-flex items-center gap-1.5">
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                {crumb.to ? (
                  <Link to={crumb.to} className="hover:text-textPrimary">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-textSecondary">{crumb.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        <h1 className="font-display text-2xl font-bold tracking-tight text-textPrimary">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-textSecondary">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
    </div>
  );
}
