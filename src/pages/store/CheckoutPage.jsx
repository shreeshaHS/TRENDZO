import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Loader2,
  Lock,
  MapPin,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useToast } from '../../hooks/useToast';
import { checkPincodeDelivery, computeDeliveryEstimate } from '../../features/store/storeService';
import { addBusinessDaysFromIst } from '../../lib/pincodeDelivery';
import { calculateGstOrderBreakdown, resolveEffectiveTaxRate } from '../../lib/gst';
import {
  executeRazorpayCheckout,
  markRazorpayPaymentFailed,
  verifyRazorpayPayment,
} from '../../lib/razorpay';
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

  const [platformSettings, setPlatformSettings] = useState(null);
  const [priorOrdersCount, setPriorOrdersCount] = useState(0);

  const [couponCode, setCouponCode] = useState(location.state?.couponCode || '');
  const [couponResult, setCouponResult] = useState(null);
  const [deliveryEstimate, setDeliveryEstimate] = useState(null);
  const [serverPricing, setServerPricing] = useState(null);
  const [pricingError, setPricingError] = useState('');

  const [paymentMethod, setPaymentMethod] = useState('razorpay');
  const [paymentState, setPaymentState] = useState({
    phase: 'idle', // idle | processing | verifying | qr_pending | failed | cancelled
    order: null,
    qrCode: null,
    message: '',
  });
  const [checkingQr, setCheckingQr] = useState(false);
  const [qrRemainingSec, setQrRemainingSec] = useState(0);

  const [addrModalOpen, setAddrModalOpen] = useState(false);
  const [addrForm, setAddrForm] = useState(EMPTY_ADDR);
  const [addrErrors, setAddrErrors] = useState({});
  const [savingAddr, setSavingAddr] = useState(false);

  const [placingOrder, setPlacingOrder] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const loadAddressesAndConfig = useCallback(async () => {
    if (!supabase || !user) return;
    setLoadingAddresses(true);
    try {
      const [addrRes, wsRes, priorRes] = await Promise.all([
        supabase
          .from('customer_addresses')
          .select('*')
          .eq('user_id', user.id)
          .order('is_default', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase
          .from('storefront_settings')
          .select(
            'site_name, platform_state, gst_pricing_mode, shipping_tax_enabled, shipping_gst_rate, razorpay_enabled, razorpay_mode, cod_enabled, supported_payment_methods'
          )
          .eq('setting_key', 'global')
          .maybeSingle(),
        supabase
          .from('orders')
          .select('id', { count: 'exact', head: true })
          .eq('customer_id', user.id)
          .not('status', 'in', '(cancelled,returned)'),
      ]);

      if (addrRes.error) throw addrRes.error;
      const addrList = addrRes.data || [];
      setAddresses(addrList);
      if (addrList.length > 0 && !selectedAddressId) {
        const def = addrList.find((a) => a.is_default) || addrList[0];
        setSelectedAddressId(def.id);
      }

      if (wsRes.data) {
        setPlatformSettings(wsRes.data);
        if (wsRes.data.razorpay_enabled === false && wsRes.data.cod_enabled !== false) {
          setPaymentMethod('cod');
        }
      }
      setPriorOrdersCount(priorRes.count ?? 0);
    } catch (err) {
      toast.error('Failed to load checkout details', getErrorMessage(err));
    } finally {
      setLoadingAddresses(false);
    }
  }, [user, selectedAddressId, toast]);

  useEffect(() => {
    loadAddressesAndConfig();
  }, [loadAddressesAndConfig]);

  // Revalidate coupon whenever subtotal or code changes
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

  // Fetch pincode serviceability + authoritative server pricing preview
  useEffect(() => {
    const addr = addresses.find((a) => a.id === selectedAddressId);
    if (!addr || !supabase) {
      setDeliveryEstimate(null);
      setServerPricing(null);
      return;
    }

    checkPincodeDelivery(addr.pincode)
      .then((res) => {
        const est = computeDeliveryEstimate({
          pincode: addr.pincode,
          pincodeRecord: res?.pincodeRecord || null,
          activeZones: res?.activeZones || [],
          activeRules: res?.activeRules || [],
          storefrontSettings: res?.storefrontSettings || null,
          orderSubtotal: summary.subtotal,
          isFirstOrder: priorOrdersCount === 0,
        });
        setDeliveryEstimate(est);
      })
      .catch(() => setDeliveryEstimate(null));

    if (items.length > 0) {
      setPricingError('');
      supabase
        .rpc('calculate_order_pricing_preview', {
          p_address_id: selectedAddressId,
          p_coupon_code: couponResult?.code || null,
          p_payment_method: paymentMethod,
        })
        .then(({ data, error }) => {
          if (!error && data) {
            setServerPricing(data);
            setPricingError('');
          } else {
            setServerPricing(null);
            setPricingError(error?.message || 'Unable to verify checkout pricing for this address.');
          }
        })
        .catch((err) => {
          setServerPricing(null);
          setPricingError(getErrorMessage(err));
        });
    } else {
      setPricingError('');
    }
  }, [
    addresses,
    selectedAddressId,
    summary.subtotal,
    priorOrdersCount,
    couponResult?.code,
    paymentMethod,
    items.length,
  ]);

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) || null;
  const fallbackGst = useMemo(() => {
    return calculateGstOrderBreakdown({
      taxMode: platformSettings?.gst_pricing_mode || 'inclusive',
      businessState: platformSettings?.platform_state || '',
      customerState: selectedAddress?.state || '',
      couponDiscount: couponResult?.discount_amount || 0,
      shippingAmount: deliveryEstimate?.chargeAmount || 0,
      shippingTaxEnabled: Boolean(platformSettings?.shipping_tax_enabled),
      shippingGstRate: Number(platformSettings?.shipping_gst_rate ?? 18),
      items: items.map((it) => ({
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        gstRate: resolveEffectiveTaxRate(it.product?.tax_categories),
      })),
    });
  }, [
    platformSettings,
    selectedAddress?.state,
    couponResult?.discount_amount,
    deliveryEstimate?.chargeAmount,
    items,
  ]);

  const totals = useMemo(() => {
    if (serverPricing) {
      return {
        taxMode: serverPricing.tax_mode || 'inclusive',
        isIntraState: Boolean(serverPricing.is_intra_state),
        subtotal: Number(serverPricing.subtotal_amount || 0),
        discount: Number(serverPricing.discount_amount || 0),
        taxableAmount: Number(serverPricing.taxable_amount || 0),
        cgstTotal: Number(serverPricing.cgst_total || 0),
        sgstTotal: Number(serverPricing.sgst_total || 0),
        igstTotal: Number(serverPricing.igst_total || 0),
        shippingAmount: Number(serverPricing.shipping_amount || 0),
        shippingTaxAmount: Number(serverPricing.shipping_tax_amount || 0),
        taxTotal: Number(serverPricing.tax_amount || 0),
        grandTotal: Number(serverPricing.grand_total || 0),
        codAllowed: Boolean(serverPricing.cod_allowed),
        razorpayEnabled: serverPricing.razorpay_enabled !== false,
      };
    }
    return {
      ...fallbackGst,
      codAllowed:
        (platformSettings?.cod_enabled ?? true) && Boolean(deliveryEstimate?.codAvailable),
      razorpayEnabled: platformSettings?.razorpay_enabled ?? true,
    };
  }, [serverPricing, fallbackGst, platformSettings, deliveryEstimate?.codAvailable]);

  const authoritativeDelivery = useMemo(() => {
    const minDays =
      serverPricing?.estimated_days_min != null
        ? Number(serverPricing.estimated_days_min)
        : deliveryEstimate?.minDays ?? null;
    const maxDays =
      serverPricing?.estimated_days_max != null
        ? Number(serverPricing.estimated_days_max)
        : deliveryEstimate?.maxDays ?? minDays;

    if (minDays == null || maxDays == null) {
      return deliveryEstimate;
    }

    const startCalc = addBusinessDaysFromIst(new Date(), minDays);
    const endCalc = addBusinessDaysFromIst(new Date(), maxDays);
    const daysLabel = minDays === maxDays ? `${minDays} day(s)` : `${minDays}–${maxDays} days`;
    const estimatedDateLabel =
      minDays === maxDays
        ? startCalc.formattedDate
        : `${startCalc.formattedDate} – ${endCalc.formattedDate}`;

    return {
      ...deliveryEstimate,
      minDays,
      maxDays,
      daysLabel,
      estimatedDateLabel,
      zoneName: serverPricing?.zone_name || deliveryEstimate?.zoneName || null,
    };
  }, [serverPricing, deliveryEstimate]);

  const qrEnabled = useMemo(() => {
    if (!totals.razorpayEnabled) return false;
    const supported = platformSettings?.supported_payment_methods;
    if (!Array.isArray(supported) || supported.length === 0) return true;
    return supported.includes('qr_code') || supported.includes('upi');
  }, [totals.razorpayEnabled, platformSettings?.supported_payment_methods]);

  // Auto-switch off COD if selected address isn't COD-eligible, or off QR if disabled
  useEffect(() => {
    if (paymentMethod === 'cod' && !totals.codAllowed && totals.razorpayEnabled) {
      setPaymentMethod('razorpay');
    } else if (paymentMethod === 'razorpay_qr' && !qrEnabled && totals.razorpayEnabled) {
      setPaymentMethod('razorpay');
    }
  }, [paymentMethod, totals.codAllowed, totals.razorpayEnabled, qrEnabled]);

  useEffect(() => {
    if (paymentState.phase !== 'qr_pending' || !paymentState.qrCode?.id || !paymentState.order?.id) {
      return undefined;
    }

    let cancelled = false;
    const poll = async () => {
      if (cancelled) return;
      try {
        const res = await verifyRazorpayPayment({
          orderId: paymentState.order.id,
          razorpayQrId: paymentState.qrCode.id,
        });
        if (!cancelled && res?.verified) {
          await refreshCart();
          const ord = res.order || paymentState.order;
          toast.success('UPI QR Payment verified!', `Order ${ord.order_number} confirmed.`);
          navigate(`/order-success/${ord.id}`, { replace: true });
        }
      } catch {
        // Keep polling while awaiting bank settlement
      }
    };

    const pollTimer = setInterval(poll, 4000);
    const updateCountdown = () => {
      const closeBy = Number(paymentState.qrCode?.closeBy || 0);
      if (!closeBy) {
        setQrRemainingSec(0);
        return;
      }
      setQrRemainingSec(Math.max(0, closeBy - Math.floor(Date.now() / 1000)));
    };
    updateCountdown();
    const tickTimer = setInterval(updateCountdown, 1000);

    return () => {
      cancelled = true;
      clearInterval(pollTimer);
      clearInterval(tickTimer);
    };
  }, [paymentState.phase, paymentState.qrCode, paymentState.order, refreshCart, toast, navigate]);

  const handleManualQrVerify = async () => {
    if (!paymentState.order?.id || !paymentState.qrCode?.id) return;
    setCheckingQr(true);
    try {
      const res = await verifyRazorpayPayment({
        orderId: paymentState.order.id,
        razorpayQrId: paymentState.qrCode.id,
      });
      if (res?.verified) {
        await refreshCart();
        const ord = res.order || paymentState.order;
        toast.success('UPI QR Payment verified!', `Order ${ord.order_number} confirmed.`);
        navigate(`/order-success/${ord.id}`, { replace: true });
        return;
      }
      toast.info(
        'Awaiting payment confirmation',
        'Complete the payment in your UPI app; confirmation happens automatically.'
      );
    } catch (err) {
      toast.error('QR status check failed', getErrorMessage(err));
    } finally {
      setCheckingQr(false);
    }
  };

  const handleCancelQr = async () => {
    const ord = paymentState.order;
    const qrId = paymentState.qrCode?.id;
    if (ord?.id && qrId) {
      await markRazorpayPaymentFailed({
        orderId: ord.id,
        razorpayQrId: qrId,
        reason: 'UPI QR cancelled by customer',
        status: 'cancelled',
      }).catch(() => {});
    }
    setPaymentState({
      phase: 'cancelled',
      order: ord,
      qrCode: null,
      message: 'UPI QR payment was cancelled. Retry anytime to complete your order.',
    });
  };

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
      setAddresses((prev) => [data, ...prev]);
      setSelectedAddressId(data.id);
      setAddrModalOpen(false);
      toast.success('Address added');
    } catch (err) {
      toast.error('Failed to add address', getErrorMessage(err));
    } finally {
      setSavingAddr(false);
    }
  };

  const runPaymentForPayload = async (payload) => {
    setPlacingOrder(true);
    setPaymentState({ phase: 'processing', order: paymentState.order, qrCode: null, message: '' });

    try {
      const res = await executeRazorpayCheckout({
        createOrderPayload: payload,
        siteName: platformSettings?.site_name || 'TRENDZO',
        onVerifying: (ord) =>
          setPaymentState({
            phase: 'verifying',
            order: ord,
            qrCode: null,
            message: 'Verifying payment securely with TRENDZO backend...',
          }),
        onVerified: async (verifyRes) => {
          await refreshCart();
          const ord = verifyRes.order;
          toast.success('Payment verified!', `Order ${ord.order_number} confirmed.`);
          navigate(`/order-success/${ord.id}`, { replace: true });
        },
        onFailed: async ({ order, error }) => {
          await refreshCart();
          setPaymentState({
            phase: 'failed',
            order,
            qrCode: null,
            message: error || 'Payment could not be completed. You can retry safely below.',
          });
          toast.error('Payment failed', error);
        },
        onDismissed: async ({ order }) => {
          await refreshCart();
          setPaymentState({
            phase: 'cancelled',
            order,
            qrCode: null,
            message: 'Payment checkout was closed before completion. Retry anytime to pay for your order.',
          });
        },
      });

      if (res?.paymentMethod === 'cod' && res.order) {
        await refreshCart();
        toast.success('COD Order placed!', `Order ${res.order.order_number} recorded.`);
        navigate(`/order-success/${res.order.id}`, { replace: true });
      } else if (res?.mode === 'dynamic_qr' && res.qrCode && res.order) {
        await refreshCart();
        setPaymentState({
          phase: 'qr_pending',
          order: res.order,
          qrCode: res.qrCode,
          message: 'Scan this dynamic UPI QR code using Google Pay, PhonePe, Paytm, or BHIM.',
        });
      }
    } catch (err) {
      setPaymentState((prev) => ({
        ...prev,
        phase: 'failed',
        qrCode: null,
        message: getErrorMessage(err),
      }));
      toast.error('Checkout error', getErrorMessage(err));
    } finally {
      setPlacingOrder(false);
    }
  };

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      toast.error('Delivery address required', 'Select or add a delivery address.');
      return;
    }
    if (deliveryEstimate?.serviceable === false) {
      toast.error('Pincode unserviceable', 'Please select a serviceable delivery address.');
      return;
    }
    if (paymentMethod === 'cod' && !totals.codAllowed) {
      toast.error('COD unavailable', 'Cash on Delivery is unavailable for this pincode or disabled.');
      return;
    }

    await runPaymentForPayload({
      addressId: selectedAddressId,
      couponCode: couponResult?.code || null,
      idempotencyKey,
      paymentMethod,
    });
  };

  if (cartLoading || loadingAddresses) {
    return (
      <div className="mx-auto max-w-[1100px] px-4 py-8">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }

  // If a pending/QR/failed Razorpay order was just created from this checkout, show dedicated screen
  if (
    paymentState.order &&
    ['verifying', 'qr_pending', 'failed', 'cancelled'].includes(paymentState.phase)
  ) {
    const ord = paymentState.order;
    const qrMinutes = String(Math.floor(qrRemainingSec / 60)).padStart(2, '0');
    const qrSeconds = String(qrRemainingSec % 60).padStart(2, '0');

    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-2xl border border-border bg-surface1 p-6 text-center shadow-xl sm:p-8">
          {paymentState.phase === 'verifying' ? (
            <>
              <Loader2 className="mx-auto h-10 w-10 animate-spin text-accent" />
              <h1 className="mt-4 font-display text-xl font-bold text-textPrimary">
                Verifying Payment
              </h1>
              <p className="mt-1 text-xs text-textSecondary">{paymentState.message}</p>
            </>
          ) : paymentState.phase === 'qr_pending' && paymentState.qrCode ? (
            <>
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-accentSoft text-accent">
                <QrCode className="h-5 w-5" />
              </div>
              <h1 className="mt-3 font-display text-xl font-bold text-textPrimary">
                Scan &amp; Pay via UPI QR
              </h1>
              <p className="mt-1 text-xs text-textSecondary">
                Order <strong className="font-mono text-accent">{ord.order_number}</strong> · Amount{' '}
                <strong className="text-textPrimary">{formatINR(ord.grand_total)}</strong>
              </p>

              <div className="mt-5 inline-flex flex-col items-center rounded-2xl border border-border bg-white p-4 shadow-sm">
                <img
                  src={paymentState.qrCode.imageUrl}
                  alt="Razorpay Dynamic UPI QR Code"
                  className="h-60 w-60 object-contain"
                />
                <p className="mt-2 text-[11px] font-medium text-neutral-700">
                  Google Pay · PhonePe · Paytm · BHIM · Any UPI App
                </p>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-surface2 px-3 py-1 text-textSecondary">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                  Listening for automatic confirmation...
                </span>
                {paymentState.qrCode.closeBy && (
                  <Badge tone={qrRemainingSec > 60 ? 'neutral' : 'warning'}>
                    {qrRemainingSec > 0
                      ? `Expires in ${qrMinutes}:${qrSeconds}`
                      : 'QR expired — regenerate below'}
                  </Badge>
                )}
              </div>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button loading={checkingQr} onClick={handleManualQrVerify}>
                  <span className="inline-flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4" /> I&apos;ve Paid — Verify Now
                  </span>
                </Button>
                <Button
                  variant="secondary"
                  loading={placingOrder}
                  onClick={() =>
                    runPaymentForPayload({
                      orderId: ord.id,
                      paymentMethod: 'razorpay',
                    })
                  }
                >
                  <span className="inline-flex items-center gap-2">
                    <CreditCard className="h-4 w-4" /> Cards / NetBanking / UPI App
                  </span>
                </Button>
                <Button variant="ghost" onClick={handleCancelQr}>
                  Cancel QR
                </Button>
              </div>
            </>
          ) : (
            <>
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-warning/15 text-warning">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h1 className="mt-4 font-display text-xl font-bold text-textPrimary">
                {paymentState.phase === 'cancelled' ? 'Payment Cancelled' : 'Payment Failed'}
              </h1>
              <p className="mt-1 text-xs text-textSecondary">
                Order <strong className="font-mono text-accent">{ord.order_number}</strong> · Payable{' '}
                <strong>{formatINR(ord.grand_total)}</strong>
              </p>
              <p className="mt-2 rounded-lg border border-danger/30 bg-danger/10 p-3 text-xs text-danger">
                {paymentState.message}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Button
                  loading={placingOrder}
                  onClick={() =>
                    runPaymentForPayload({
                      orderId: ord.id,
                      paymentMethod: 'razorpay',
                    })
                  }
                >
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw className="h-4 w-4" /> Retry Razorpay Payment
                  </span>
                </Button>
                {qrEnabled && (
                  <Button
                    variant="secondary"
                    loading={placingOrder}
                    onClick={() =>
                      runPaymentForPayload({
                        orderId: ord.id,
                        paymentMethod: 'razorpay_qr',
                      })
                    }
                  >
                    <span className="inline-flex items-center gap-2">
                      <QrCode className="h-4 w-4" /> Generate UPI QR
                    </span>
                  </Button>
                )}
                <Link to={`/account/orders/${ord.id}`}>
                  <Button variant="secondary">View Order Details</Button>
                </Link>
              </div>
            </>
          )}
        </div>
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

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-textPrimary">Checkout</h1>
          <p className="mt-1 text-xs text-textMuted">
            Step 1: Delivery Address · Step 2: Review Items · Step 3: Payment Method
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
                  <div className="flex min-w-0 items-center gap-3">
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
                        {resolveEffectiveTaxRate(item.product?.tax_categories) > 0
                          ? ` · ${resolveEffectiveTaxRate(item.product?.tax_categories)}% GST`
                          : ''}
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

          {/* 3. Payment Method Selection */}
          <section className="rounded-2xl border border-border bg-surface1 p-5">
            <h2 className="mb-4 flex items-center gap-2 font-display text-base font-bold text-textPrimary">
              <ShieldCheck className="h-4 w-4 text-accent" /> 3. Select Payment Method
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {totals.razorpayEnabled && (
                <label
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    paymentMethod === 'razorpay'
                      ? 'border-accent bg-accentSoft/30'
                      : 'border-border bg-surface2 hover:border-borderStrong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="payment_method"
                        value="razorpay"
                        checked={paymentMethod === 'razorpay'}
                        onChange={() => setPaymentMethod('razorpay')}
                        className="accent-accent"
                      />
                      <CreditCard className="h-4 w-4 text-accent" />
                      <span className="text-sm font-semibold text-textPrimary">
                        Online via Razorpay
                      </span>
                    </div>
                    {platformSettings?.razorpay_mode === 'test' && (
                      <Badge tone="warning">Test Mode</Badge>
                    )}
                  </div>
                  <p className="mt-2 text-xs text-textSecondary">
                    Pay securely with UPI, Debit/Credit Cards, NetBanking, or supported Wallets.
                    Verified automatically by server signature check.
                  </p>
                </label>
              )}

              {qrEnabled && (
                <label
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    paymentMethod === 'razorpay_qr'
                      ? 'border-accent bg-accentSoft/30'
                      : 'border-border bg-surface2 hover:border-borderStrong'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="payment_method"
                        value="razorpay_qr"
                        checked={paymentMethod === 'razorpay_qr'}
                        onChange={() => setPaymentMethod('razorpay_qr')}
                        className="accent-accent"
                      />
                      <QrCode className="h-4 w-4 text-accent" />
                      <span className="text-sm font-semibold text-textPrimary">
                        UPI QR Code (Scan &amp; Pay)
                      </span>
                    </div>
                    <Badge tone="accent">Instant</Badge>
                  </div>
                  <p className="mt-2 text-xs text-textSecondary">
                    Generates a dynamic Razorpay UPI QR code for Google Pay, PhonePe, Paytm &amp;
                    BHIM with automatic verification.
                  </p>
                </label>
              )}

              <label
                className={`rounded-xl border p-4 transition-colors ${
                  !totals.codAllowed
                    ? 'cursor-not-allowed border-border bg-surface2/40 opacity-60'
                    : paymentMethod === 'cod'
                    ? 'cursor-pointer border-accent bg-accentSoft/30'
                    : 'cursor-pointer border-border bg-surface2 hover:border-borderStrong'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="payment_method"
                    value="cod"
                    disabled={!totals.codAllowed}
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="accent-accent"
                  />
                  <Banknote className="h-4 w-4 text-success" />
                  <span className="text-sm font-semibold text-textPrimary">
                    Cash on Delivery (COD)
                  </span>
                </div>
                <p className="mt-2 text-xs text-textSecondary">
                  {totals.codAllowed
                    ? 'Pay in cash or UPI upon doorstep delivery.'
                    : 'Unavailable for this pincode or currently disabled.'}
                </p>
              </label>
            </div>
          </section>
        </div>

        {/* Summary Column */}
        <div className="lg:col-span-4">
          <div className="sticky top-24 space-y-4 rounded-2xl border border-border bg-surface1 p-5">
            <h2 className="font-display text-lg font-bold text-textPrimary">Order & GST Summary</h2>

            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Coupon code"
                aria-label="Coupon code"
                value={couponCode}
                onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                className="h-9 flex-1 rounded-lg border border-border bg-surface2 px-3 font-mono text-xs uppercase text-textPrimary"
              />
            </div>

            <div className="space-y-2 border-t border-border pt-3 text-sm tabular-nums">
              <div className="flex justify-between text-textSecondary">
                <span>Item Subtotal</span>
                <span>{formatINR(totals.subtotal)}</span>
              </div>
              {totals.discount > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupon ({couponResult?.code})</span>
                  <span>-{formatINR(totals.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-textMuted">
                <span>Taxable Value ({totals.taxMode === 'inclusive' ? 'GST Incl.' : 'GST Excl.'})</span>
                <span>{formatINR(totals.taxableAmount)}</span>
              </div>
              {totals.cgstTotal > 0 && (
                <div className="flex justify-between text-xs text-textSecondary">
                  <span>CGST</span>
                  <span>{formatINR(totals.cgstTotal)}</span>
                </div>
              )}
              {totals.sgstTotal > 0 && (
                <div className="flex justify-between text-xs text-textSecondary">
                  <span>SGST</span>
                  <span>{formatINR(totals.sgstTotal)}</span>
                </div>
              )}
              {totals.igstTotal > 0 && (
                <div className="flex justify-between text-xs text-textSecondary">
                  <span>IGST</span>
                  <span>{formatINR(totals.igstTotal)}</span>
                </div>
              )}
              <div className="flex justify-between text-textSecondary">
                <span>Shipping</span>
                <span>{totals.shippingAmount > 0 ? formatINR(totals.shippingAmount) : '₹0.00'}</span>
              </div>
              {totals.shippingTaxAmount > 0 && (
                <div className="flex justify-between text-xs text-textSecondary">
                  <span>Shipping GST</span>
                  <span>{formatINR(totals.shippingTaxAmount)}</span>
                </div>
              )}
              {authoritativeDelivery?.daysLabel && (
                <div className="flex justify-between text-xs text-textMuted">
                  <span>
                    Estimated Delivery
                    {authoritativeDelivery.zoneName ? ` (${authoritativeDelivery.zoneName})` : ''}
                  </span>
                  <span>
                    {authoritativeDelivery.daysLabel} ({authoritativeDelivery.estimatedDateLabel})
                  </span>
                </div>
              )}
              {deliveryEstimate?.serviceable === false && (
                <p className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-medium text-danger">
                  Delivery is currently marked unavailable for this pincode.
                </p>
              )}
              {pricingError && deliveryEstimate?.serviceable !== false && (
                <p className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-xs font-medium text-danger">
                  {pricingError}
                </p>
              )}
              <div className="flex justify-between border-t border-border pt-2 text-base font-bold text-textPrimary">
                <span>Total Payable</span>
                <span>{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            <Button
              size="lg"
              className="w-full"
              loading={placingOrder}
              disabled={
                !selectedAddressId ||
                summary.hasUnavailableItems ||
                deliveryEstimate?.serviceable === false ||
                Boolean(pricingError) ||
                (paymentMethod === 'razorpay' && !totals.razorpayEnabled) ||
                (paymentMethod === 'razorpay_qr' && !qrEnabled) ||
                (paymentMethod === 'cod' && !totals.codAllowed)
              }
              onClick={handlePlaceOrder}
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4" />
                {paymentMethod === 'razorpay_qr'
                  ? `Pay ${formatINR(totals.grandTotal)} via UPI QR`
                  : paymentMethod === 'razorpay'
                  ? `Pay ${formatINR(totals.grandTotal)} via Razorpay`
                  : `Place COD Order (${formatINR(totals.grandTotal)})`}
              </span>
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-[11px] text-textMuted">
              <Lock className="h-3 w-3" /> Server-calculated GST & payment verification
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
