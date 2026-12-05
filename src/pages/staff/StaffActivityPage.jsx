import { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { PageHeader } from '../../layouts/PageHeader';
import { DataTable } from '../../components/ui/DataTable';
import { Badge } from '../../components/ui/Badge';
import { ErrorBanner } from '../../components/ui/StateViews';

export function StaffActivityPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadActivity = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('audit_logs')
        .select('id, action, entity_type, entity_id, metadata, created_at')
        .eq('actor_id', user.id)
        .order('created_at', { ascending: false })
        .limit(100);
      if (err) throw err;
      setRows(data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadActivity();
  }, [loadActivity]);

  const columns = [
    {
      key: 'created_at',
      label: 'Timestamp',
      render: (r) => <span className="text-xs text-textSecondary">{formatDateTime(r.created_at)}</span>,
    },
    {
      key: 'action',
      label: 'Action',
      render: (r) => <Badge tone="accent">{r.action}</Badge>,
    },
    {
      key: 'entity',
      label: 'Entity',
      render: (r) => (
        <div className="text-xs">
          <span className="font-medium text-textPrimary">{r.entity_type}</span>
          {r.entity_id && (
            <span className="ml-1.5 font-mono text-[11px] text-textMuted">
              {String(r.entity_id).slice(0, 12)}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'metadata',
      label: 'Details',
      render: (r) => (
        <span className="block max-w-md truncate font-mono text-[11px] text-textMuted">
          {r.metadata && Object.keys(r.metadata).length > 0 ? JSON.stringify(r.metadata) : '—'}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Activity History"
        subtitle="Immutable audit log of actions recorded by your account."
        breadcrumbs={[{ label: 'My Activity' }]}
      />

      {error && <ErrorBanner message={error} onRetry={loadActivity} />}

      <DataTable
        columns={columns}
        rows={rows}
        loading={loading}
        emptyTitle="No recorded actions yet"
        emptyDescription="Operational updates, stock adjustments, and ticket replies you perform appear here."
        emptyIcon={History}
      />
    </div>
  );
}
