import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Minus, Plus, ShoppingCart, Tag, Trash2, X } from 'lucide-react';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { fetchActivePublicCoupons } from '../../features/store/storeService';
import { formatINR } from '../../lib/formatters';
import { getErrorMessage, supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingSkeleton } from '../../components/ui/StateViews';

export function CartPage() {
  const { items, loading, summary, updateQuantity, removeItem, clearCart } = useCart();
  const toast = useToast();
  const navigate = useNavigate();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponMessage, setCouponMessage] = useState('');
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [publicCoupons, setPublicCoupons] = useState([]);

  useEffect(() => {
    fetchActivePublicCoupons().then(setPublicCoupons);
  }, []);

  const handleApplyCoupon = async (codeOverride = null) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!code || !supabase) return;
    setValidatingCoupon(true);
    setCouponMessage('');
    try {
      const { data, error } = await supabase.rpc('validate_coupon_for_customer', {
        p_code: code,
        p_subtotal: summary.subtotal,
      });
      if (error) throw error;
      if (data?.valid) {
        setAppliedCoupon(data);
        setCouponInput(data.code);
        setCouponMessage(data.message);
        toast.success('Coupon applied', data.message);
      } else {
        setAppliedCoupon(null);
        setCouponMessage(data?.message || 'Invalid coupon.');
        toast.error('Coupon not eligible', data?.message || 'Invalid coupon.');
      }
    } catch (err) {
      toast.error('Coupon validation failed', getErrorMessage(err));
    } finally {
      setValidatingCoupon(false);
    }
  };

  const discountAmount = Number(appliedCoupon?.discount_amount || 0);
  const estimatedTotal = Math.max(0, summary.subtotal - discountAmount + summary.estimatedTax);

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-textPrimary">Shopping Cart</h1>
          <p className="mt-1 text-xs text-textMuted">{summary.itemCount} item(s) in your bag</p>
        </div>
        {items.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clearCart}>
            Clear Cart
          </Button>
        )}
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface1">
          <EmptyState
            icon={ShoppingCart}
            title="Your cart is empty"
            description="Browse Trenzo products and add items to your cart."
            action={
              <Link to="/shop">
                <Button size="sm">Continue Shopping</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Items List */}
          <div className="space-y-4 lg:col-span-8">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-4 rounded-xl border border-border bg-surface1 p-4 sm:flex-row sm:items-center"
              >
                <Link
                  to={`/product/${item.product?.slug}`}
                  className="h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-surface2"
                >
                  {item.image ? (
                    <img
                      src={item.image}
                      alt={item.product?.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-[10px] text-textMuted">
                      No IMG
                    </div>
                  )}
                </Link>

                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-textMuted">
                    {item.product?.brands?.name || 'Trenzo'}
                  </p>
                  <Link
                    to={`/product/${item.product?.slug}`}
                    className="block truncate text-sm font-semibold text-textPrimary hover:text-accent"
                  >
                    {item.product?.title}
                  </Link>
                  {item.variant && (
                    <p className="mt-0.5 text-xs text-textSecondary">
                      Variant: {item.variant.variant_name} ({item.variant.sku})
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <span className="font-semibold tabular-nums text-textPrimary">
                      {formatINR(item.unitPrice)}
                    </span>
                    {item.unitMrp > item.unitPrice && (
                      <span className="text-xs text-textMuted line-through tabular-nums">
                        {formatINR(item.unitMrp)}
                      </span>
                    )}
                    {!item.isAvailable ? (
                      <Badge tone="danger">Unavailable</Badge>
                    ) : item.quantity > item.availableStock ? (
                      <Badge tone="warning">Only {item.availableStock} left</Badge>
                    ) : (
                      <Badge tone="success">In Stock</Badge>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <div className="inline-flex h-9 items-center rounded-lg border border-border bg-surface2">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={item.quantity <= 1}
                      onClick={() => updateQuantity(item, item.quantity - 1)}
                      className="px-2.5 text-textSecondary hover:text-textPrimary disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={!item.isAvailable || item.quantity >= item.availableStock}
                      onClick={() => updateQuantity(item, item.quantity + 1)}
                      className="px-2.5 text-textSecondary hover:text-textPrimary disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-display text-sm font-bold tabular-nums text-textPrimary">
                      {formatINR(item.lineTotal)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeItem(item)}
                      aria-label="Remove item"
                      className="rounded p-1 text-textMuted hover:text-danger"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Order Summary & Coupons */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-2xl border border-border bg-surface1 p-5 space-y-4">
              <h2 className="font-display text-lg font-bold text-textPrimary">Order Summary</h2>

              {/* Coupon Input */}
              <div className="space-y-2 border-b border-border pb-4">
                <label
                  htmlFor="cart-coupon"
                  className="text-xs font-semibold uppercase tracking-wide text-textSecondary"
                >
                  Apply Coupon Code
                </label>
                <div className="flex gap-2">
                  <input
                    id="cart-coupon"
                    type="text"
                    placeholder="Enter code"
                    value={couponInput}
                    onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    className="h-9 flex-1 rounded-lg border border-border bg-surface2 px-3 text-xs font-mono uppercase text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
                  />
                  {appliedCoupon ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setAppliedCoupon(null);
                        setCouponInput('');
                        setCouponMessage('');
                      }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={validatingCoupon}
                      onClick={() => handleApplyCoupon()}
                    >
                      Apply
                    </Button>
                  )}
                </div>
                {couponMessage && (
                  <p className={`text-xs ${appliedCoupon ? 'text-success' : 'text-danger'}`}>
                    {couponMessage}
                  </p>
                )}
              </div>

              <div className="space-y-2 text-sm tabular-nums">
                <div className="flex justify-between text-textSecondary">
                  <span>Subtotal</span>
                  <span>{formatINR(summary.subtotal)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-success">
                    <span>Coupon ({appliedCoupon.code})</span>
                    <span>-{formatINR(discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-textSecondary">
                  <span>Configured GST Estimate</span>
                  <span>{formatINR(summary.estimatedTax)}</span>
                </div>
                <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-textPrimary">
                  <span>Estimated Total</span>
                  <span>{formatINR(estimatedTotal)}</span>
                </div>
              </div>

              <p className="text-[11px] text-textMuted">
                Final prices, stock, coupon eligibility, GST, and shipping are revalidated on the
                server during checkout.
              </p>

              <Button
                size="lg"
                className="w-full"
                disabled={summary.hasUnavailableItems || summary.subtotal <= 0}
                onClick={() =>
                  navigate('/checkout', {
                    state: { couponCode: appliedCoupon?.code || '' },
                  })
                }
              >
                <span className="inline-flex items-center gap-2">
                  Proceed to Checkout <ArrowRight className="h-4 w-4" />
                </span>
              </Button>
            </div>

            {publicCoupons.length > 0 && (
              <div className="rounded-2xl border border-border bg-surface1 p-4 space-y-2.5">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-textPrimary">
                  <Tag className="h-3.5 w-3.5 text-accent" /> Available Offers
                </p>
                {publicCoupons.slice(0, 4).map((c) => (
                  <div
                    key={c.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface2 p-2.5 text-xs"
                  >
                    <div>
                      <p className="font-mono font-bold text-accent">{c.code}</p>
                      <p className="text-[11px] text-textMuted">
                        {c.description ||
                          (c.discount_type === 'percentage'
                            ? `${c.discount_value}% off`
                            : `${formatINR(c.discount_value)} off`)}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleApplyCoupon(c.code)}
                    >
                      Apply
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
