import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDateTime } from '../lib/formatters';
import { PageHeader } from '../layouts/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import { Badge, statusToTone } from '../components/ui/Badge';

export function ActivityLogsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('all');
  const [page, setPage] = useState(1);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('audit_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(300);
      if (err) throw err;
      setRows(data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const entityTypes = useMemo(
    () => Array.from(new Set(rows.map((r) => r.entity_type).filter(Boolean))).sort(),
    [rows]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((log) => {
      if (entityFilter !== 'all' && log.entity_type !== entityFilter) return false;
      if (!q) return true;
      return (
        log.action.toLowerCase().includes(q) ||
        (log.actor_email || '').toLowerCase().includes(q) ||
        (log.entity_id || '').toLowerCase().includes(q)
      );
    });
  }, [rows, search, entityFilter]);

  const pageSize = 15;
  const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp',
      render: (r) => <span className="text-xs text-textSecondary">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'actor',
      label: 'Actor',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-textPrimary">{r.actor_email || 'System'}</p>
          {r.actor_role && <Badge tone={statusToTone(r.actor_role)}>{r.actor_role}</Badge>}
        </div>
      ),
    },
    {
      key: 'action',
      label: 'Action',
      render: (r) => <span className="font-mono text-xs font-semibold text-accent">{r.action}</span>,
    },
    {
      key: 'entity',
      label: 'Entity',
      render: (r) => (
        <div className="text-xs">
          <p className="font-medium text-textPrimary">{r.entity_type}</p>
          <p className="font-mono text-textMuted">{r.entity_id || '—'}</p>
        </div>
      ),
    },
    {
      key: 'metadata',
      label: 'Metadata',
      render: (r) => (
        <pre className="max-w-xs overflow-x-auto rounded bg-surface2 px-2 py-1 text-[11px] text-textSecondary">
          {JSON.stringify(r.metadata || {})}
        </pre>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Activity & Audit Logs"
        subtitle="Immutable trail of privileged admin operations (updates and deletions blocked in PostgreSQL)."
        breadcrumbs={[{ label: 'Administration' }, { label: 'Activity Logs' }]}
      />

      <DataTable
        columns={columns}
        rows={paged}
        loading={loading}
        error={error}
        onRetry={loadData}
        searchValue={search}
        onSearchChange={(v) => {
          setSearch(v);
          setPage(1);
        }}
        searchPlaceholder="Search action, actor email, or entity ID..."
        page={page}
        pageSize={pageSize}
        totalCount={filtered.length}
        onPageChange={setPage}
        hasActiveFilters={Boolean(search) || entityFilter !== 'all'}
        onResetFilters={() => {
          setSearch('');
          setEntityFilter('all');
          setPage(1);
        }}
        filters={
          <select
            value={entityFilter}
            onChange={(e) => {
              setEntityFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by entity type"
            className="h-9 rounded-lg border border-border bg-surface2 px-3 text-sm text-textPrimary"
          >
            <option value="all">All Entities</option>
            {entityTypes.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        }
        emptyTitle="No activity logged yet"
        emptyDescription="Admin mutations automatically write immutable audit records here."
      />
    </div>
  );
}
