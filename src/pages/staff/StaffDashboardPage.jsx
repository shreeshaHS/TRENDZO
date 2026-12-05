import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Headset,
  ShoppingCart,
  Truck,
} from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { PageHeader } from '../../layouts/PageHeader';
import { Card, MetricCard } from '../../components/ui/Card';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

export function StaffDashboardPage() {
  const { user, profile, roleName, hasPermission } = useAuth();
  const canOrders = hasPermission('orders.read');
  const canInventory = hasPermission('inventory.read');
  const canSupport = hasPermission('support.read');
  const canDelivery = hasPermission('delivery.read');
  const canTasks = hasPermission('tasks.read');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [data, setData] = useState({
    pendingTasks: 0,
    completedTasks: 0,
    myTasks: [],
    pendingOrders: 0,
    assignedOrders: 0,
    lowStockCount: 0,
    openTickets: 0,
    assignedDeliveries: 0,
    recentLogs: [],
  });

  const loadDashboard = useCallback(async () => {
    if (!supabase || !user) return;
    setLoading(true);
    setError(null);
    try {
      const [tasksRes, ordersRes, balRes, ticketsRes, delivRes, logsRes] = await Promise.all([
        canTasks
          ? supabase
              .from('staff_tasks')
              .select('id, title, priority, status, due_at')
              .eq('assigned_to', user.id)
              .order('created_at', { ascending: false })
          : Promise.resolve({ data: [] }),
        canOrders
          ? supabase.from('orders').select('id, status, assigned_staff_id')
          : Promise.resolve({ data: [] }),
        canInventory
          ? supabase.from('inventory_balances').select('quantity_on_hand, low_stock_threshold')
          : Promise.resolve({ data: [] }),
        canSupport
          ? supabase.from('support_tickets').select('id, status, assigned_to')
          : Promise.resolve({ data: [] }),
        canDelivery
          ? supabase.rpc('get_my_assigned_deliveries')
          : Promise.resolve({ data: [] }),
        supabase
          .from('audit_logs')
          .select('id, action, entity_type, created_at')
          .eq('actor_id', user.id)
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      const taskRows = tasksRes.data || [];
      const orderRows = ordersRes.data || [];
      const balRows = balRes.data || [];
      const ticketRows = ticketsRes.data || [];
      const delivRows = delivRes.data || [];

      setData({
        pendingTasks: taskRows.filter((t) => t.status === 'pending' || t.status === 'in_progress').length,
        completedTasks: taskRows.filter((t) => t.status === 'completed').length,
        myTasks: taskRows.slice(0, 5),
        pendingOrders: orderRows.filter((o) => o.status === 'pending' || o.status === 'processing').length,
        assignedOrders: orderRows.filter((o) => o.assigned_staff_id === user.id).length,
        lowStockCount: balRows.filter((b) => Number(b.quantity_on_hand) <= Number(b.low_stock_threshold)).length,
        openTickets: ticketRows.filter((t) => ['open', 'in_progress', 'waiting_customer'].includes(t.status)).length,
        assignedDeliveries: delivRows.filter((d) => d.shipment_status !== 'delivered').length,
        recentLogs: logsRes.data || [],
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user, canTasks, canOrders, canInventory, canSupport, canDelivery]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div>
      <PageHeader
        title={`Welcome, ${profile?.full_name || profile?.email || 'Team Member'}`}
        subtitle={`Personalized operations workspace for role: ${roleName}. Only authorized metrics are displayed.`}
      />

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadDashboard} />
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {canTasks && (
              <MetricCard
                label="My Active Tasks"
                value={data.pendingTasks}
                hint={`${data.completedTasks} completed`}
                icon={ClipboardList}
                tone="accent"
              />
            )}
            {canOrders && (
              <MetricCard
                label="Orders Requiring Action"
                value={data.pendingOrders}
                hint={`${data.assignedOrders} assigned directly to you`}
                icon={ShoppingCart}
              />
            )}
            {canInventory && (
              <MetricCard
                label="Low-Stock Alerts"
                value={data.lowStockCount}
                hint="At or below threshold"
                icon={AlertTriangle}
                tone={data.lowStockCount > 0 ? 'warning' : 'success'}
              />
            )}
            {canSupport && (
              <MetricCard
                label="Open Support Tickets"
                value={data.openTickets}
                hint="Awaiting resolution"
                icon={Headset}
              />
            )}
            {canDelivery && (
              <MetricCard
                label="Active Deliveries"
                value={data.assignedDeliveries}
                hint="Assigned shipments in queue"
                icon={Truck}
              />
            )}
            {!canOrders && !canInventory && !canSupport && !canDelivery && (
              <MetricCard
                label="Completed Tasks"
                value={data.completedTasks}
                icon={CheckCircle2}
                tone="success"
              />
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {canTasks && (
              <Card
                title="My Assigned Tasks"
                action={
                  <Link to="/staff/tasks" className="text-xs font-semibold text-accent hover:underline">
                    View all →
                  </Link>
                }
              >
                {data.myTasks.length === 0 ? (
                  <EmptyState title="No tasks assigned" description="Tasks assigned by your Admin or Manager will appear here." />
                ) : (
                  <ul className="divide-y divide-border">
                    {data.myTasks.map((t) => (
                      <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-sm font-semibold text-textPrimary">{t.title}</p>
                          <p className="text-xs text-textMuted">
                            Priority: {t.priority} {t.due_at ? `· Due ${formatDateTime(t.due_at)}` : ''}
                          </p>
                        </div>
                        <Badge tone={statusToTone(t.status === 'completed' ? 'success' : t.status)}>
                          {t.status.replace(/_/g, ' ')}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            )}

            <Card
              title="My Recent Activity"
              action={
                <Link to="/staff/activity" className="text-xs font-semibold text-accent hover:underline">
                  Full log →
                </Link>
              }
            >
              {data.recentLogs.length === 0 ? (
                <EmptyState title="No recent activity" description="Your operational actions are recorded immutably." />
              ) : (
                <ul className="divide-y divide-border">
                  {data.recentLogs.map((log) => (
                    <li key={log.id} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <p className="font-mono font-semibold text-accent">{log.action}</p>
                        <p className="text-textMuted">{log.entity_type}</p>
                      </div>
                      <span className="text-textSecondary">{formatDateTime(log.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
