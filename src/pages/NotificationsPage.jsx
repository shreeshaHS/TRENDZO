import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDateTime } from '../lib/formatters';
import { useToast } from '../hooks/useToast';
import { PageHeader } from '../layouts/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge, statusToTone } from '../components/ui/Badge';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';

export function NotificationsPage() {
  const { pathname } = useLocation();
  const isStaffWorkspace = pathname.startsWith('/staff');
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await supabase
        .from('notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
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

  const markRead = async (id) => {
    try {
      const { error: err } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .eq('id', id);
      if (err) throw err;
      loadData();
    } catch (err) {
      toast.error('Failed to mark read', getErrorMessage(err));
    }
  };

  const markAllRead = async () => {
    const unreadIds = rows.filter((r) => !r.is_read).map((r) => r.id);
    if (unreadIds.length === 0) return;
    try {
      const { error: err } = await supabase
        .from('notifications')
        .update({ is_read: true, read_at: new Date().toISOString() })
        .in('id', unreadIds);
      if (err) throw err;
      toast.success('All notifications marked read');
      loadData();
    } catch (err) {
      toast.error('Failed to update notifications', getErrorMessage(err));
    }
  };

  const unreadCount = rows.filter((r) => !r.is_read).length;

  return (
    <div>
      <PageHeader
        title={isStaffWorkspace ? 'Staff Notifications' : 'Admin Notifications'}
        subtitle="In-app operational alerts backed by the notifications table."
        breadcrumbs={
          isStaffWorkspace
            ? [{ label: 'Notifications' }]
            : [{ label: 'Administration' }, { label: 'Notifications' }]
        }
        actions={
          unreadCount > 0 && (
            <Button variant="secondary" size="sm" onClick={markAllRead}>
              <span className="inline-flex items-center gap-1.5">
                <CheckCheck className="h-4 w-4" /> Mark All Read ({unreadCount})
              </span>
            </Button>
          )
        }
      />

      {error ? (
        <ErrorBanner message={error} onRetry={loadData} />
      ) : loading ? (
        <LoadingSkeleton rows={5} />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={Bell}
            title="No notifications"
            description="Real operational alerts (low stock, admin events) will appear here when created."
          />
        </Card>
      ) : (
        <Card padding="p-0">
          <ul className="divide-y divide-border">
            {rows.map((n) => (
              <li
                key={n.id}
                className={`flex flex-wrap items-start justify-between gap-4 px-5 py-4 ${
                  n.is_read ? 'opacity-75' : 'bg-accentSoft/20'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={statusToTone(n.severity)}>{n.severity}</Badge>
                    <p className="text-sm font-semibold text-textPrimary">{n.title}</p>
                    {!n.is_read && <Badge tone="accent">Unread</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-textSecondary">{n.message}</p>
                  <p className="mt-1 text-[11px] text-textMuted">{formatDateTime(n.created_at)}</p>
                </div>
                <div className="flex items-center gap-2">
                  {n.action_url && (
                    <Link to={n.action_url}>
                      <Button size="sm" variant="secondary">
                        Open
                      </Button>
                    </Link>
                  )}
                  {!n.is_read && (
                    <Button size="sm" variant="ghost" onClick={() => markRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
