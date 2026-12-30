import { useCallback, useEffect, useMemo, useState } from 'react';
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
  BarChart3,
} from 'lucide-react';
import { supabase, getErrorMessage } from '../lib/supabase';
import {
  buildDailyOrderSeries,
  buildPaymentMethodBreakdown,
  groupCountBreakdown,
} from '../lib/analytics';
import { formatDateTime, formatINR } from '../lib/formatters';
import { PageHeader } from '../layouts/PageHeader';
import { Card, MetricCard } from '../components/ui/Card';
import { Badge, statusToTone } from '../components/ui/Badge';
import {
  DonutBreakdownChart,
  HorizontalBarList,
  TrendAreaChart,
} from '../components/ui/Charts';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../components/ui/StateViews';
import { Button } from '../components/ui/Button';

const STATUS_COLORS = {
  delivered: 'var(--color-success)',
  confirmed: 'var(--color-info)',
  processing: 'var(--color-accent)',
  shipped: 'var(--color-gold)',
  pending: 'var(--color-warning)',
  cancelled: 'var(--color-danger)',
  returned: '#8B5CF6',
};

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [trendDays, setTrendDays] = useState(14);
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
    orderRows: [],
    categoryBreakdown: [],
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
        supabase.from('products').select('id, status, is_archived, category_id'),
        supabase.from('categories').select('id, name').eq('is_archived', false),
        supabase
          .from('user_roles')
          .select('id, roles!inner(code)', { count: 'exact', head: true })
          .eq('roles.code', 'customer'),
        supabase.from('sellers').select('id', { count: 'exact', head: true }),
        supabase
          .from('orders')
          .select('id, status, payment_status, payment_method, grand_total, placed_at'),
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

      const categoryRows = categoriesRes.data || [];
      const catNameById = Object.fromEntries(categoryRows.map((c) => [c.id, c.name]));

      const productRows = (productsRes.data || []).filter((p) => !p.is_archived);
      const activeProducts = productRows.filter((p) => p.status === 'active').length;
      const inactiveProducts = productRows.filter((p) => p.status !== 'active').length;
      const categoryBreakdown = groupCountBreakdown(
        productRows,
        (p) => catNameById[p.category_id] || 'Uncategorized'
      ).slice(0, 6);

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
        categories: categoryRows.length,
        customers: customersRes.count || 0,
        sellers: sellersRes.count || 0,
        orders: orderRows.length,
        lowStockCount,
        grossOrderValue,
        paidOrderValue,
        orderRows,
        categoryBreakdown,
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

  const dailyOrderSeries = useMemo(
    () => buildDailyOrderSeries(stats.orderRows, trendDays),
    [stats.orderRows, trendDays]
  );

  const orderStatusSlices = useMemo(
    () =>
      groupCountBreakdown(stats.orderRows, (o) => o.status).map((s) => ({
        ...s,
        color: STATUS_COLORS[s.key] || undefined,
      })),
    [stats.orderRows]
  );

  const paymentMethodSlices = useMemo(
    () =>
      buildPaymentMethodBreakdown(stats.orderRows).map((m) => ({
        key: m.key,
        label: m.label,
        value: m.count,
      })),
    [stats.orderRows]
  );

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

          {/* Visual Analytics Charts */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <Card
                title="Revenue & Order Trend"
                subtitle={`Daily verified paid revenue vs gross order value (last ${trendDays} days)`}
                action={
                  <div className="flex items-center gap-1 rounded-lg border border-border bg-surface2 p-0.5">
                    {[7, 14, 30].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setTrendDays(d)}
                        className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                          trendDays === d
                            ? 'bg-accent text-white'
                            : 'text-textSecondary hover:text-textPrimary'
                        }`}
                      >
                        {d}D
                      </button>
                    ))}
                  </div>
                }
              >
                <TrendAreaChart
                  data={dailyOrderSeries}
                  primaryKey="paidRevenue"
                  primaryLabel="Verified Paid"
                  secondaryKey="grossRevenue"
                  secondaryLabel="Gross Orders"
                  isCurrency
                />
              </Card>
            </div>

            <div className="lg:col-span-5">
              <Card
                title="Order Status Breakdown"
                subtitle="Distribution across fulfillment lifecycle"
                action={
                  <Link
                    to="/admin/orders"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                  >
                    View all <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              >
                <DonutBreakdownChart
                  slices={orderStatusSlices}
                  centerLabel="Orders"
                  emptyText="Order distribution chart will appear once orders exist."
                />
              </Card>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card
              title="Catalog Distribution by Category"
              subtitle="Top categories by active/draft product count"
              action={<BarChart3 className="h-4 w-4 text-textMuted" />}
            >
              <HorizontalBarList
                items={stats.categoryBreakdown.map((c) => ({
                  key: c.key,
                  label: c.label,
                  value: c.value,
                  hint: `(${c.percent}%)`,
                }))}
                formatValue={(v) => `${v} products`}
                emptyText="No products categorized yet."
              />
            </Card>

            <Card
              title="Checkout Payment Mix"
              subtitle="Razorpay vs COD order share"
              action={
                <Link
                  to="/admin/payments"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  Payments <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            >
              <DonutBreakdownChart
                slices={paymentMethodSlices}
                centerLabel="Checkouts"
                emptyText="Payment method split will populate once orders are placed."
              />
            </Card>
          </div>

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
