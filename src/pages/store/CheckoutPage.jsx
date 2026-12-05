import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CheckCircle2, Lock, MapPin, Plus, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { checkPincodeDelivery, computeDeliveryEstimate } from '../../features/store/storeService';
import { formatINR } from '../../lib/formatters';
import { validatePincode } from '../../lib/validators';
import { getErrorMessage, supabase } from '../../lib/supabase';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/FormFields';
import { EmptyState, LoadingSkeleton } from '../../components/ui/StateViews';

const EMPTY_ADDR = {
  label: 'Home',
  recipient_name: '',
  phone: '',
  address_line1: '',
  address_line2: '',
  landmark: '',
  city: '',
  state: '',
  pincode: '',
};

export function CheckoutPage() {
  const { user, profile } = useAuth();
  const { items, summary, loading: cartLoading, refreshCart } = useCart();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [addresses, setAddresses] = useState([]);
  const [loadingAddresses, setLoadingAddresses] = useState(true);
  const [selectedAddressId, setSelectedAddressId] = useState('');

  const [couponCode, setCouponCode] = useState(location.state?.couponCode || '');
  const [couponResult, setCouponResult] = useState(null);
  const [shippingPreview, setShippingPreview] = useState(0);
  const [deliveryEstimate, setDeliveryEstimate] = useState(null);

  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDR);
  const [addrErrors, setAddrErrors] = useState({});
  const [savingAddr, setSavingAddr] = useState(false);

  const [placingOrder, setPlacingOrder] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const loadAddresses = useCallback(async () => {
    if (!supabase || !user) return;
    setLoadingAddresses(true);
    try {
      const { data, error } = await supabase
        .from('customer_addresses')
        .select('*')
        .eq('user_id', user.id)
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: false });
      if (error) throw error;
      setAddresses(data || []);
      if ((data || []).length > 0 && !selectedAddressId) {
        const def = data.find((a) => a.is_default) || data[0];
        setSelectedAddressId(def.id);
      }
    } catch (err) {
      toast.error('Failed to load addresses', getErrorMessage(err));
    } finally {
      setLoadingAddresses(false);
    }
  }, [user, selectedAddressId, toast]);

  useEffect(() => {
    loadAddresses();
  }, [loadAddresses]);

  // Revalidate coupon on checkout load if passed from cart
  useEffect(() => {
    if (!couponCode || !supabase || summary.subtotal <= 0) {
      setCouponResult(null);
      return;
    }
    supabase
      .rpc('validate_coupon_for_customer', {
        p_code: couponCode,
        p_subtotal: summary.subtotal,
      })
      .then(({ data }) => {
        if (data?.valid) setCouponResult(data);
        else setCouponResult(null);
      });
  }, [couponCode, summary.subtotal]);

  // Preview configured shipping charge & delivery window when address changes
  useEffect(() => {
    const addr = addresses.find((a) => a.id === selectedAddressId);
    if (!addr) {
      setShippingPreview(0);
      setDeliveryEstimate(null);
      return;
    }
    checkPincodeDelivery(addr.pincode)
      .then((res) => {
        const est = computeDeliveryEstimate({
          pincodeRecord: res?.pincodeRecord || null,
          activeRules: res?.activeRules || [],
          orderSubtotal: summary.subtotal,
        });
        setShippingPreview(est.chargeAmount);
        setDeliveryEstimate(est);
      })
      .catch(() => {
        setShippingPreview(0);
        setDeliveryEstimate(null);
      });
  }, [addresses, selectedAddressId, summary.subtotal]);

  const handleSaveNewAddress = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!addrForm.recipient_name.trim()) errs.recipient_name = 'Recipient name is required.';
    if (!addrForm.phone.trim()) errs.phone = 'Phone number is required.';
    if (!addrForm.address_line1.trim()) errs.address_line1 = 'Address line is required.';
    if (!addrForm.city.trim()) errs.city = 'City is required.';
    if (!addrForm.state.trim()) errs.state = 'State is required.';
    if (!validatePincode(addrForm.pincode)) errs.pincode = 'Enter valid 6-digit pincode.';
    setAddrErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSavingAddr(true);
    try {
      const { data, error } = await supabase
        .from('customer_addresses')
        .insert({
          user_id: user.id,
          label: addrForm.label.trim() || 'Home',
          recipient_name: addrForm.recipient_name.trim(),
          phone: addrForm.phone.trim(),
          address_line1: addrForm.address_line1.trim(),
          address_line2: addrForm.address_line2.trim() || null,
          landmark: addrForm.landmark.trim() || null,
          city: addrForm.city.trim(),
          state: addrForm.state.trim(),
          pincode: addrForm.pincode.trim(),
          is_default: addresses.length === 0,
        })
        .select('*')
        .single();
      if (error) throw error;
      toast.success('Address saved');
      setAddrModalOpen(false);
      setAddrForm(EMPTY_ADDR);
      setSelectedAddressId(data.id);
      await loadAddresses();
    } catch (err) {
      toast.error('Failed to save address', getErrorMessage(err));
    } finally {
      setSavingAddr(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      toast.error('Delivery address required', 'Select or add a delivery address.');
      return;
    }
    if (!supabase) return;

    setPlacingOrder(true);
    try {
      const { data: order, error } = await supabase.rpc('place_customer_order', {
        p_address_id: selectedAddressId,
        p_coupon_code: couponResult?.code || null,
        p_idempotency_key: idempotencyKey,
      });
      if (error) throw error;

      await refreshCart();
      toast.success('Order placed!', `Order ${order.order_number} confirmed.`);
      navigate(`/order-success/${order.id}`, { replace: true });
    } catch (err) {
      toast.error('Order placement failed', getErrorMessage(err));
    } finally {
      setPlacingOrder(false);
    }
  };

  if (cartLoading || loadingAddresses) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-8">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-10">
        <div className="rounded-2xl border border-border bg-surface1">
          <EmptyState
            title="Your cart is empty"
            description="Add items to your cart before proceeding to checkout."
            action={
              <Link to="/shop">
                <Button size="sm">Shop Now</Button>
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  const discount = Number(couponResult?.discount_amount || 0);
  const finalEstimate = Math.max(0, summary.subtotal - discount + summary.estimatedTax + shippingPreview);

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-textPrimary">Checkout</h1>
          <p className="mt-1 text-xs text-textMuted">
            Step 1: Delivery Address · Step 2: Review & Confirm Order
          </p>
        </div>
        <Link to="/cart" className="text-xs font-semibold text-accent hover:underline">
          ← Edit Cart
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Delivery Address */}
          <section className="rounded-2xl border border-border bg-surface1 p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-textPrimary">
                <MapPin className="h-4 w-4 text-accent" /> 1. Select Delivery Address
              </h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setAddrForm({ ...EMPTY_ADDR, recipient_name: profile?.full_name || '' });
                  setAddrErrors({});
                  setAddrModalOpen(true);
                }}
              >
                <span className="inline-flex items-center gap-1">
                  <Plus className="h-3.5 w-3.5" /> New Address
                </span>
              </Button>
            </div>

            {addresses.length === 0 ? (
              <p className="text-xs text-textSecondary">
                No saved addresses yet. Add a delivery address to place your order.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {addresses.map((addr) => {
                  const selected = selectedAddressId === addr.id;
                  return (
                    <label
                      key={addr.id}
                      className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                        selected
                          ? 'border-accent bg-accentSoft/30'
                          : 'border-border bg-surface2 hover:border-borderStrong'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="delivery_address"
                            checked={selected}
                            onChange={() => setSelectedAddressId(addr.id)}
                            className="accent-accent"
                          />
                          <span className="text-sm font-semibold text-textPrimary">
                            {addr.recipient_name}
                          </span>
                        </div>
                        <Badge tone="neutral">{addr.label}</Badge>
                      </div>
                      <p className="mt-2 text-xs text-textSecondary">
                        {addr.address_line1}
                        {addr.address_line2 ? `, ${addr.address_line2}` : ''}
                      </p>
                      <p className="text-xs text-textSecondary">
                        {addr.city}, {addr.state} — <span className="font-mono">{addr.pincode}</span>
                      </p>
                      <p className="mt-1 text-xs text-textMuted">Phone: {addr.phone}</p>
                    </label>
                  );
                })}
              </div>
            )}
          </section>

          {/* 2. Review Items */}
          <section className="rounded-2xl border border-border bg-surface1 p-5">
            <h2 className="mb-4 font-display text-base font-bold text-textPrimary">
              2. Review Items ({summary.itemCount})
            </h2>
            <ul className="divide-y divide-border">
              {items.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {item.image && (
                      <img
                        src={item.image}
                        alt={item.product?.title}
                        className="h-12 w-12 rounded-lg border border-border object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-textPrimary">
                        {item.product?.title}
                      </p>
                      <p className="text-xs text-textMuted">
                        {item.variant ? item.variant.variant_name : 'Standard'} · Qty: {item.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-textPrimary">
                    {formatINR(item.lineTotal)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          {/* 3. Payment Notice (No payment gateway in Phase 2) */}
          <section className="rounded-2xl border border-info/40 bg-info/10 p-5">
            <div className="flex items-start gap-3">
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-info" />
              <div>
                <h2 className="text-sm font-bold text-textPrimary">
                  3. Order Placement Mode (Payment Pending)
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-textSecondary">
                  Online payment gateway integration is scheduled for a future release. Confirming
                  here creates your verified order with status <strong>Pending</strong> and payment
                  status <strong>Pending</strong> using live server-side prices and stock checks. No
                  card or UPI credentials are collected.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Summary Column */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 rounded-2xl border border-border bg-surface1 p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-textPrimary">Order Summary</h2>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Coupon code"
                aria-label="Coupon code"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                className="h-9 flex-1 rounded-lg border border-border bg-surface2 px-3 text-xs font-mono uppercase text-textPrimary"
              />
            </div>

            <div className="space-y-2 border-t border-border pt-3 text-sm tabular-nums">
              <div className="flex justify-between text-textSecondary">
                <span>Subtotal</span>
                <span>{formatINR(summary.subtotal)}</span>
              </div>
              {discount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupon ({couponResult.code})</span>
                  <span>-{formatINR(discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-textSecondary">
                <span>Configured GST</span>
                <span>{formatINR(summary.estimatedTax)}</span>
              </div>
              <div className="flex justify-between text-textSecondary">
                <span>Shipping</span>
                <span>{shippingPreview > 0 ? formatINR(shippingPreview) : '₹0.00'}</span>
              </div>
              {deliveryEstimate?.daysLabel && (
                <div className="flex justify-between text-xs text-textMuted">
                  <span>Estimated Delivery</span>
                  <span>
                    {deliveryEstimate.daysLabel} ({deliveryEstimate.estimatedDateLabel})
                  </span>
                </div>
              )}
              {deliveryEstimate?.serviceable === false && (
                <p className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-medium text-danger">
                  Delivery is currently marked unavailable for this pincode.
                </p>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-textPrimary">
                <span>Total Payable</span>
                <span>{formatINR(finalEstimate)}</span>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full"
              loading={placingOrder}
              disabled={!selectedAddressId || summary.hasUnavailableItems}
              onClick={handlePlaceOrder}
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" /> Confirm Order
              </span>
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-textMuted">
              <Lock className="h-3 w-3" /> Validated atomically by PostgreSQL
            </p>
          </div>
        </div>
      </div>

      <Modal
        open={addrModalOpen}
        onClose={() => setAddrModalOpen(false)}
        title="Add Delivery Address"
        maxWidth="max-w-xl"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddrModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="checkout-addr-form" loading={savingAddr}>
              Save Address
            </Button>
          </>
        }
      >
        <form
          id="checkout-addr-form"
          onSubmit={handleSaveNewAddress}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <Input
            id="ca-label"
            label="Label"
            value={addrForm.label}
            onChange={(e) => setAddrForm({ ...addrForm, label: e.target.value })}
          />
          <Input
            id="ca-name"
            label="Recipient Name"
            required
            value={addrForm.recipient_name}
            onChange={(e) => setAddrForm({ ...addrForm, recipient_name: e.target.value })}
            error={addrErrors.recipient_name}
          />
          <Input
            id="ca-phone"
            label="Phone"
            required
            value={addrForm.phone}
            onChange={(e) => setAddrForm({ ...addrForm, phone: e.target.value })}
            error={addrErrors.phone}
          />
          <Input
            id="ca-pin"
            label="6-Digit Pincode"
            required
            maxLength={6}
            value={addrForm.pincode}
            onChange={(e) => setAddrForm({ ...addrForm, pincode: e.target.value })}
            error={addrErrors.pincode}
          />
          <div className="sm:col-span-2">
            <Input
              id="ca-line1"
              label="Address Line 1"
              required
              value={addrForm.address_line1}
              onChange={(e) => setAddrForm({ ...addrForm, address_line1: e.target.value })}
              error={addrErrors.address_line1}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              id="ca-line2"
              label="Address Line 2 / Area"
              value={addrForm.address_line2}
              onChange={(e) => setAddrForm({ ...addrForm, address_line2: e.target.value })}
            />
          </div>
          <Input
            id="ca-city"
            label="City"
            required
            value={addrForm.city}
            onChange={(e) => setAddrForm({ ...addrForm, city: e.target.value })}
            error={addrErrors.city}
          />
          <Input
            id="ca-state"
            label="State"
            required
            value={addrForm.state}
            onChange={(e) => setAddrForm({ ...addrForm, state: e.target.value })}
            error={addrErrors.state}
          />
        </form>
      </Modal>
    </div>
  );
}
