import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { Button } from './Button';
import { EmptyState, ErrorBanner, LoadingSkeleton } from './StateViews';

export function DataTable({
  columns,
  rows = [],
  loading = false,
  error = null,
  onRetry,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search...',
  filters,
  onResetFilters,
  hasActiveFilters = false,
  sortField,
  sortDirection = 'asc',
  onSortChange,
  page = 1,
  pageSize = 10,
  totalCount = 0,
  onPageChange,
  emptyTitle = 'No matching records',
  emptyDescription = 'Adjust your filters or create a new record.',
  emptyAction,
  rowKey = 'id',
}) {
  const totalPages = Math.max(1, Math.ceil((totalCount || rows.length) / pageSize));

  return (
    <div className="rounded-xl border border-border bg-surface1">
      {/* Toolbar */}
      {(onSearchChange || filters) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
          <div className="flex flex-1 flex-wrap items-center gap-2.5">
            {onSearchChange && (
              <div className="relative min-w-[220px] flex-1 max-w-sm">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-textMuted" />
                <input
                  type="search"
                  value={searchValue}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="h-9 w-full rounded-lg border border-border bg-surface2 pl-9 pr-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
                />
              </div>
            )}
            {filters}
          </div>
          {hasActiveFilters && onResetFilters && (
            <Button variant="ghost" size="sm" onClick={onResetFilters}>
              <span className="inline-flex items-center gap-1">
                <X className="h-3.5 w-3.5" /> Reset
              </span>
            </Button>
          )}
        </div>
      )}

      {/* Body */}
      {error ? (
        <div className="p-4">
          <ErrorBanner message={error} onRetry={onRetry} />
        </div>
      ) : loading ? (
        <LoadingSkeleton rows={6} />
      ) : rows.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-surface2/60 text-xs font-semibold uppercase tracking-wider text-textMuted">
                {columns.map((col) => {
                  const isSorted = sortField && col.sortKey === sortField;
                  return (
                    <th key={col.key} className={`px-4 py-3 ${col.headerClassName || ''}`}>
                      {col.sortKey && onSortChange ? (
                        <button
                          type="button"
                          onClick={() => onSortChange(col.sortKey)}
                          className="inline-flex items-center gap-1 hover:text-textPrimary"
                        >
                          <span>{col.label}</span>
                          {isSorted &&
                            (sortDirection === 'asc' ? (
                              <ArrowUp className="h-3.5 w-3.5 text-accent" />
                            ) : (
                              <ArrowDown className="h-3.5 w-3.5 text-accent" />
                            ))}
                        </button>
                      ) : (
                        col.label
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row[rowKey]} className="transition-colors hover:bg-surface2/50">
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-3 align-middle ${col.cellClassName || ''}`}>
                      {col.render ? col.render(row) : row[col.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {!loading && !error && rows.length > 0 && onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-textMuted">
          <span className="tabular-nums">
            Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalCount || rows.length)} of{' '}
            {totalCount || rows.length}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              variant="secondary"
              size="sm"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="px-2 font-medium text-textSecondary tabular-nums">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
