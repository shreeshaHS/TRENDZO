import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  FolderTree,
  Users,
  ShoppingCart,
  AlertTriangle,
  Store,
  IndianRupee,
  ArrowRight,
} from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { formatDateTime, formatINR } from '../lib/formatters';
import { PageHeader } from '../layouts/PageHeader';
import { Card, MetricCard } from '../components/ui/Card';
import { Badge, statusToTone } from '../components/ui/Badge';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Button } from '../components/ui/Button';

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [stats, setStats] = useState({
    totalProducts: 0,
    activeProducts: 0,
    inactiveProducts: 0,
    categories: 0,
    customers: 0,
    sellers: 0,
    orders: 0,
    lowStockCount: 0,
    grossOrderValue: 0,
    paidOrderValue: 0,
    orderStatusCounts: {},
    recentOrders: [],
    recentLogs: [],
    recentProducts: [],
  });

  const loadDashboard = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setError(null);
    try {
      const [
        productsRes,
        categoriesRes,
        customersRes,
        sellersRes,
        ordersRes,
        balancesRes,
        recentOrdersRes,
        recentLogsRes,
        recentProductsRes,
      ] = await Promise.all([
        supabase.from('products').select('id, status, is_archived'),
        supabase.from('categories').select('id', { count: 'exact', head: true }).eq('is_archived', false),
        supabase
          .from('user_roles')
          .select('id, roles!inner(code)', { count: 'exact', head: true })
          .eq('roles.code', 'customer'),
        supabase.from('sellers').select('id', { count: 'exact', head: true }),
        supabase.from('orders').select('id, status, payment_status, grand_total'),
        supabase.from('inventory_balances').select('quantity_on_hand, low_stock_threshold'),
        supabase
          .from('orders')
          .select('id, order_number, status, payment_status, grand_total, placed_at')
          .order('placed_at', { ascending: false })
          .limit(5),
        supabase
          .from('audit_logs')
          .select('id, actor_email, actor_role, action, entity_type, created_at')
          .order('created_at', { ascending: false })
          .limit(6),
        supabase
          .from('products')
          .select('id, title, status, selling_price, updated_at')
          .eq('is_archived', false)
          .order('updated_at', { ascending: false })
          .limit(5),
      ]);

      const allErrors = [
        productsRes.error,
        categoriesRes.error,
        sellersRes.error,
        ordersRes.error,
        balancesRes.error,
      ].filter(Boolean);
      if (allErrors.length > 0) throw allErrors[0];

      const productRows = (productsRes.data || []).filter((p) => !p.is_archived);
      const activeProducts = productRows.filter((p) => p.status === 'active').length;
      const inactiveProducts = productRows.filter((p) => p.status !== 'active').length;

      const orderRows = ordersRes.data || [];
      const orderStatusCounts = {};
      let grossOrderValue = 0;
      let paidOrderValue = 0;

      for (const ord of orderRows) {
        orderStatusCounts[ord.status] = (orderStatusCounts[ord.status] || 0) + 1;
        const amt = Number(ord.grand_total || 0);
        grossOrderValue += amt;
        if (ord.payment_status === 'paid') {
          paidOrderValue += amt;
        }
      }

      const lowStockCount = (balancesRes.data || []).filter(
        (b) => Number(b.quantity_on_hand) <= Number(b.low_stock_threshold)
      ).length;

      setStats({
        totalProducts: productRows.length,
        activeProducts,
        inactiveProducts,
        categories: categoriesRes.count || 0,
        customers: customersRes.count || 0,
        sellers: sellersRes.count || 0,
        orders: orderRows.length,
        lowStockCount,
        grossOrderValue,
        paidOrderValue,
        orderStatusCounts,
        recentOrders: recentOrdersRes.data || [],
        recentLogs: recentLogsRes.data || [],
        recentProducts: recentProductsRes.data || [],
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  return (
    <div>
      <PageHeader
        title="Dashboard Overview"
        subtitle="Live operational metrics derived strictly from verified Supabase records."
        actions={
          <Link to="/admin/products/new">
            <Button size="sm">Add Product</Button>
          </Link>
        }
      />

      {error && (
        <div className="mb-6">
          <ErrorBanner message={error} onRetry={loadDashboard} />
        </div>
      )}

      {loading ? (
        <LoadingSkeleton rows={6} />
      ) : (
        <div className="space-y-6">
          {/* Primary Metric Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              label="Total Products"
              value={stats.totalProducts}
              hint={`${stats.activeProducts} active · ${stats.inactiveProducts} draft/inactive`}
              icon={Package}
              tone="accent"
            />
            <MetricCard
              label="Categories"
              value={stats.categories}
              hint="Main categories & subcategories"
              icon={FolderTree}
            />
            <MetricCard
              label="Low-Stock Variants"
              value={stats.lowStockCount}
              hint="At or below configured threshold"
              icon={AlertTriangle}
              tone={stats.lowStockCount > 0 ? 'warning' : 'success'}
            />
            <MetricCard
              label="Total Orders"
              value={stats.orders}
              hint={`Gross: ${formatINR(stats.grossOrderValue)}`}
              icon={ShoppingCart}
            />
            <MetricCard
              label="Verified Paid Order Value"
              value={formatINR(stats.paidOrderValue)}
              hint="Only orders with payment_status = paid"
              icon={IndianRupee}
              tone="success"
            />
            <MetricCard
              label="Registered Customers"
              value={stats.customers}
              hint="Customer-tier accounts"
              icon={Users}
            />
            <MetricCard
              label="Marketplace Sellers"
              value={stats.sellers}
              hint="Seller profiles recorded"
              icon={Store}
            />
          </div>

          {/* Order Status Breakdown */}
          <Card
            title="Order Status Summary"
            subtitle="Counts grouped by verified order status"
            action={
              <Link to="/admin/orders" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
                View all orders <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            }
          >
            {stats.orders === 0 ? (
              <EmptyState
                title="No orders recorded yet"
                description="Order metrics will populate once real orders exist in the orders table."
              />
            ) : (
              <div className="flex flex-wrap gap-3">
                {Object.entries(stats.orderStatusCounts).map(([status, count]) => (
                  <div
                    key={status}
                    className="flex items-center gap-2.5 rounded-lg border border-border bg-surface2 px-3.5 py-2"
                  >
                    <Badge tone={statusToTone(status)}>{status}</Badge>
                    <span className="font-display text-lg font-bold tabular-nums text-textPrimary">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Activity, Recent Orders & Recent Products */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card title="Recent Orders" padding="p-0">
              {stats.recentOrders.length === 0 ? (
                <EmptyState title="No recent orders" description="Orders will appear here when created." />
              ) : (
                <ul className="divide-y divide-border">
                  {stats.recentOrders.map((o) => (
                    <li key={o.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div>
                        <Link
                          to={`/admin/orders/${o.id}`}
                          className="text-sm font-semibold text-textPrimary hover:text-accent"
                        >
                          {o.order_number}
                        </Link>
                        <p className="text-xs text-textMuted">{formatDateTime(o.placed_at)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums text-textPrimary">
                          {formatINR(o.grand_total)}
                        </p>
                        <Badge tone={statusToTone(o.status)}>{o.status}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card title="Recent Product Updates" padding="p-0">
              {stats.recentProducts.length === 0 ? (
                <EmptyState title="No products yet" description="Create your first product in Catalog." />
              ) : (
                <ul className="divide-y divide-border">
                  {stats.recentProducts.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-0">
                        <Link
                          to={`/admin/products/${p.id}`}
                          className="block truncate text-sm font-semibold text-textPrimary hover:text-accent"
                        >
                          {p.title}
                        </Link>
                        <p className="text-xs text-textMuted">{formatDateTime(p.updated_at)}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums text-textPrimary">
                          {formatINR(p.selling_price)}
                        </p>
                        <Badge tone={statusToTone(p.status)}>{p.status}</Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card
              title="Recent Admin Activity"
              padding="p-0"
              action={
                <Link to="/admin/activity-logs" className="text-xs font-semibold text-accent hover:underline">
                  Full log
                </Link>
              }
            >
              {stats.recentLogs.length === 0 ? (
                <EmptyState title="No audit activity yet" description="Privileged admin changes are logged here." />
              ) : (
                <ul className="divide-y divide-border">
                  {stats.recentLogs.map((log) => (
                    <li key={log.id} className="px-5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-textPrimary">{log.action}</span>
                        <Badge tone="neutral">{log.entity_type}</Badge>
                      </div>
                      <p className="mt-1 truncate text-xs text-textMuted">
                        {log.actor_email || 'System'} · {formatDateTime(log.created_at)}
                      </p>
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
