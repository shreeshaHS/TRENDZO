import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Download, Package, ShoppingBag, Ticket, Truck } from 'lucide-react';
import { supabase, getErrorMessage } from '../../lib/supabase';
import { groupCountBreakdown } from '../../lib/analytics';
import { recordAdminActivity } from '../../lib/audit';
import { formatDateTime } from '../../lib/formatters';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { PageHeader } from '../../layouts/PageHeader';
import { Card, MetricCard } from '../../components/ui/Card';
import { DonutBreakdownChart, HorizontalBarList } from '../../components/ui/Charts';
import { Button } from '../../components/ui/Button';
import { Badge, statusToTone } from '../../components/ui/Badge';
import { ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

function escapeCsvCell(value) {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function StaffReportsPage() {
  const { user, hasPermission } = useAuth();
  const canReadTeamReports = hasPermission('reports.read');
  const canExport = hasPermission('reports.export');
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [exporting, setExporting] = useState(false);

  const [personalStats, setPersonalStats] = useState({
    assignedOrders: 0,
    completedTasks: 0,
    openTasks: 0,
    assignedTickets: 0,
    assignedShipments: 0,
    deliveredShipments: 0,
  });

  const [teamStats, setTeamStats] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);

  const loadReports = useCallback(async () => {
    if (!supabase || !user?.id) return;
    setLoading(true);
    setError(null);
    try {
      const [myOrdersRes, myTasksRes, myTicketsRes, myShipmentsRes] = await Promise.all([
        supabase
          .from('orders')
          .select('id, order_number, status, grand_total, placed_at')
          .eq('assigned_staff_id', user.id)
          .order('placed_at', { ascending: false })
          .limit(20),
        supabase
          .from('staff_tasks')
          .select('id, status')
          .eq('assigned_to', user.id),
        supabase
          .from('support_tickets')
          .select('id, status')
          .eq('assigned_to', user.id),
        supabase
          .from('shipments')
          .select('id, status')
          .eq('assigned_delivery_staff_id', user.id),
      ]);

      if (myOrdersRes.error) throw myOrdersRes.error;
      if (myTasksRes.error) throw myTasksRes.error;
      if (myTicketsRes.error) throw myTicketsRes.error;
      if (myShipmentsRes.error) throw myShipmentsRes.error;

      const tasks = myTasksRes.data || [];
      const shipments = myShipmentsRes.data || [];

      setPersonalStats({
        assignedOrders: (myOrdersRes.data || []).length,
        completedTasks: tasks.filter((t) => t.status === 'completed').length,
        openTasks: tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').length,
        assignedTickets: (myTicketsRes.data || []).length,
        assignedShipments: shipments.length,
        deliveredShipments: shipments.filter((s) => s.status === 'delivered').length,
      });
      setRecentOrders(myOrdersRes.data || []);

      if (canReadTeamReports) {
        const [allOrdersRes, lowStockRes, openTicketsRes, allShipmentsRes] = await Promise.all([
          supabase.from('orders').select('id, status'),
          supabase
            .from('inventory_balances')
            .select('id, quantity_on_hand, reserved_quantity, low_stock_threshold'),
          supabase
            .from('support_tickets')
            .select('id, status')
            .in('status', ['open', 'in_progress', 'waiting_customer']),
          supabase.from('shipments').select('id, status'),
        ]);

        const orders = allOrdersRes.data || [];
        const balances = lowStockRes.data || [];
        const allShipments = allShipmentsRes.data || [];

        setTeamStats({
          totalOrders: orders.length,
          pendingOrders: orders.filter((o) =>
            ['pending', 'confirmed', 'processing'].includes(o.status)
          ).length,
          lowStockItems: balances.filter((b) => {
            const available = Math.max(
              0,
              Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)
            );
            return available <= Number(b.low_stock_threshold ?? 5);
          }).length,
          activeTickets: (openTicketsRes.data || []).length,
          activeShipments: allShipments.filter((s) =>
            ['pending', 'packed', 'dispatched', 'in_transit', 'out_for_delivery'].includes(
              s.status
            )
          ).length,
          orderSlices: groupCountBreakdown(orders, (o) => o.status),
        });
      } else {
        setTeamStats(null);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user?.id, canReadTeamReports]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const personalWorkloadItems = useMemo(
    () => [
      {
        key: 'orders',
        label: 'Assigned Orders',
        value: personalStats.assignedOrders,
        color: 'var(--color-accent)',
      },
      {
        key: 'open_tasks',
        label: 'Open Tasks',
        value: personalStats.openTasks,
        color: 'var(--color-warning)',
      },
      {
        key: 'done_tasks',
        label: 'Completed Tasks',
        value: personalStats.completedTasks,
        color: 'var(--color-success)',
      },
      {
        key: 'tickets',
        label: 'Assigned Tickets',
        value: personalStats.assignedTickets,
        color: 'var(--color-info)',
      },
      {
        key: 'deliveries_done',
        label: 'Delivered Shipments',
        value: personalStats.deliveredShipments,
        color: 'var(--color-gold)',
      },
    ],
    [personalStats]
  );

  const handleExportCsv = async () => {
    if (!canExport) {
      toast.error('Export restricted', 'You need reports.export permission to download CSV.');
      return;
    }
    setExporting(true);
    try {
      const rows = [
        ['Scope', 'Metric', 'Value', 'Generated At'],
        ['Personal', 'Assigned Orders (Recent 20)', personalStats.assignedOrders, new Date().toISOString()],
        ['Personal', 'Open Tasks', personalStats.openTasks, new Date().toISOString()],
        ['Personal', 'Completed Tasks', personalStats.completedTasks, new Date().toISOString()],
        ['Personal', 'Assigned Support Tickets', personalStats.assignedTickets, new Date().toISOString()],
        ['Personal', 'Assigned Deliveries', personalStats.assignedShipments, new Date().toISOString()],
        ['Personal', 'Delivered Shipments', personalStats.deliveredShipments, new Date().toISOString()],
      ];

      if (teamStats) {
        rows.push(
          ['Team', 'Total Orders', teamStats.totalOrders, new Date().toISOString()],
          ['Team', 'Pending / Processing Orders', teamStats.pendingOrders, new Date().toISOString()],
          ['Team', 'Low Stock SKUs', teamStats.lowStockItems, new Date().toISOString()],
          ['Team', 'Active Support Tickets', teamStats.activeTickets, new Date().toISOString()],
          ['Team', 'In-Progress Shipments', teamStats.activeShipments, new Date().toISOString()]
        );
      }

      const csvContent = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `trendzo-staff-operations-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      await recordAdminActivity('staff_report.exported', 'report', user.id, {
        included_team_summary: Boolean(teamStats),
      });
      toast.success('Operational summary exported');
    } catch (err) {
      toast.error('Export failed', getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Operational Reports"
        subtitle="Real-time workload metrics from your assigned operations and authorized team views."
        breadcrumbs={[{ label: 'Reports' }]}
        actions={
          canExport && (
            <Button variant="secondary" size="sm" loading={exporting} onClick={handleExportCsv}>
              <Download className="mr-1.5 inline h-4 w-4" />
              Export CSV
            </Button>
          )
        }
      />

      {error && <ErrorBanner message={error} onRetry={loadReports} />}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Assigned Orders"
              value={personalStats.assignedOrders}
              hint="Orders routed to you"
              icon={ShoppingBag}
              tone="accent"
            />
            <MetricCard
              label="Tasks (Open / Done)"
              value={`${personalStats.openTasks} / ${personalStats.completedTasks}`}
              hint="Personal task queue"
              icon={BarChart3}
              tone="warning"
            />
            <MetricCard
              label="Support Tickets"
              value={personalStats.assignedTickets}
              hint="Tickets assigned to you"
              icon={Ticket}
            />
            <MetricCard
              label="Deliveries (Done / Total)"
              value={`${personalStats.deliveredShipments} / ${personalStats.assignedShipments}`}
              hint="Assigned shipments"
              icon={Truck}
              tone="success"
            />
          </div>

          {teamStats && (
            <Card
              title="Team Operations Summary"
              subtitle="Cross-functional metrics visible via reports.read permission."
            >
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="rounded-lg border border-border bg-surface2 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-textMuted">Total Orders</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-textPrimary">
                    {teamStats.totalOrders}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface2 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-textMuted">Pending Fulfillment</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-warning">
                    {teamStats.pendingOrders}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface2 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-textMuted">Low Stock Alerts</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xl font-bold tabular-nums text-danger">
                    <Package className="h-4 w-4" />
                    {teamStats.lowStockItems}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface2 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-textMuted">Open Tickets</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-textPrimary">
                    {teamStats.activeTickets}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-surface2 p-3">
                  <p className="text-[11px] uppercase tracking-wide text-textMuted">Active Shipments</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-accent">
                    {teamStats.activeShipments}
                  </p>
                </div>
              </div>
            </Card>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <Card
              title="My Workload Visualization"
              subtitle="Comparison across assigned orders, tasks, tickets, and deliveries"
            >
              <HorizontalBarList items={personalWorkloadItems} />
            </Card>

            {teamStats ? (
              <Card
                title="Team Order Lifecycle Chart"
                subtitle="Live share of team orders by fulfillment status"
              >
                <DonutBreakdownChart
                  slices={teamStats.orderSlices}
                  centerLabel="Team Orders"
                  emptyText="No team order data yet."
                />
              </Card>
            ) : (
              <Card
                title="Delivery Completion Rate"
                subtitle="Completed vs pending assigned shipments"
              >
                <DonutBreakdownChart
                  slices={[
                    {
                      key: 'delivered',
                      label: 'Delivered',
                      value: personalStats.deliveredShipments,
                      color: 'var(--color-success)',
                    },
                    {
                      key: 'remaining',
                      label: 'Pending / In-Transit',
                      value: Math.max(
                        0,
                        personalStats.assignedShipments - personalStats.deliveredShipments
                      ),
                      color: 'var(--color-warning)',
                    },
                  ]}
                  centerLabel="Shipments"
                  emptyText="No shipments assigned to your profile yet."
                />
              </Card>
            )}
          </div>

          <Card
            title="Recently Assigned Orders"
            subtitle="Latest orders directly assigned to your staff profile."
          >
            {recentOrders.length === 0 ? (
              <p className="text-xs text-textMuted">No orders currently assigned to your account.</p>
            ) : (
              <div className="divide-y divide-border">
                {recentOrders.slice(0, 10).map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-textPrimary">{order.order_number}</span>
                      <span className="ml-2 text-textMuted">{formatDateTime(order.placed_at)}</span>
                    </div>
                    <Badge tone={statusToTone(order.status)}>{order.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
