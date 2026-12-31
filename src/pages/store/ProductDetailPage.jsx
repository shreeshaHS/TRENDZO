import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Heart,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Star,
  ZoomIn,
} from 'lucide-react';
import {
  buildVariantAttributeAxes,
  checkPincodeDelivery,
  computeDeliveryEstimate,
  fetchProductDetailBySlug,
  fetchStorefrontSettings,
  mergeProductSpecifications,
} from '../../features/store/storeService';
import { calculateDiscountPercent, formatDate, formatINR } from '../../lib/formatters';
import { validatePincode } from '../../lib/validators';
import { getErrorMessage, supabase } from '../../lib/supabase';
import { useAuth } from '../../hooks/useAuth';
import { useCart } from '../../hooks/useCart';
import { useWishlist } from '../../hooks/useWishlist';
import { useToast } from '../../hooks/useToast';
import { ProductCard } from '../../components/store/ProductCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Textarea } from '../../components/ui/FormFields';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

const RECENTLY_VIEWED_KEY = 'trenzo_recently_viewed_v1';

export function ProductDetailPage() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const toast = useToast();

  const [product, setProduct] = useState(null);
  const [storeSettings, setStoreSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [selectedVariantId, setSelectedVariantId] = useState(null);
  const [activeImageUrl, setActiveImageUrl] = useState(null);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);

  const [pincode, setPincode] = useState('');
  const [pincodeStatus, setPincodeStatus] = useState(null);
  const [checkingPincode, setCheckingPincode] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [data, ws] = await Promise.all([
        fetchProductDetailBySlug(slug),
        fetchStorefrontSettings().catch(() => null),
      ]);
      setProduct(data);
      setStoreSettings(ws);
      if (data) {
        document.title = `${data.title} — TRENDZO`;
        const defVar = data.defaultVariant;
        setSelectedVariantId(defVar?.id || null);
        const variantImg = defVar
          ? data.sortedImages.find((img) => img.variant_id === defVar.id)
          : null;
        setActiveImageUrl(variantImg?.public_url || data.primaryImage || null);

        try {
          const existing = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) || '[]');
          const next = [data.id, ...(Array.isArray(existing) ? existing.filter((x) => x !== data.id) : [])].slice(0, 8);
          localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadProduct();
    setQuantity(1);
    setPincodeStatus(null);
  }, [loadProduct]);

  const selectedVariant = useMemo(() => {
    if (!product) return null;
    return (
      product.activeVariants.find((v) => v.id === selectedVariantId) ||
      product.defaultVariant ||
      null
    );
  }, [product, selectedVariantId]);

  const variantImages = useMemo(() => {
    if (!product) return [];
    if (!selectedVariant) return product.sortedImages;
    const specific = product.sortedImages.filter((i) => i.variant_id === selectedVariant.id);
    const general = product.sortedImages.filter((i) => !i.variant_id);
    return specific.length > 0 ? [...specific, ...general] : product.sortedImages;
  }, [product, selectedVariant]);

  const attributeAxes = useMemo(
    () => buildVariantAttributeAxes(product?.activeVariants || []),
    [product]
  );

  const selectedAttributeMap = useMemo(() => {
    const map = {};
    for (const vav of selectedVariant?.variant_attribute_values || []) {
      const attrId = vav.attributes?.id;
      const label = vav.attribute_options?.label || vav.custom_value;
      const optionKey = vav.attribute_options?.id || (label ? `custom:${label}` : null);
      if (attrId && optionKey) map[attrId] = optionKey;
    }
    return map;
  }, [selectedVariant]);

  const mergedSpecs = useMemo(
    () => mergeProductSpecifications(product, selectedVariant),
    [product, selectedVariant]
  );

  const handleSelectVariant = (variant) => {
    setSelectedVariantId(variant.id);
    setQuantity(1);
    const specificImg = product?.sortedImages.find((img) => img.variant_id === variant.id);
    const fallbackImg =
      product?.sortedImages.find((img) => !img.variant_id) || product?.sortedImages[0];
    if (specificImg) {
      setActiveImageUrl(specificImg.public_url);
    } else if (fallbackImg) {
      setActiveImageUrl(fallbackImg.public_url);
    }
  };

  const handleSelectAttributeOption = (attributeId, optionKey) => {
    if (!product?.activeVariants?.length) return;
    const desired = { ...selectedAttributeMap, [attributeId]: optionKey };

    const matchesOption = (v, aId, oKey) =>
      (v.variant_attribute_values || []).some((vav) => {
        if (vav.attributes?.id !== aId) return false;
        const lbl = vav.attribute_options?.label || vav.custom_value;
        const key = vav.attribute_options?.id || (lbl ? `custom:${lbl}` : null);
        return key === oKey;
      });

    const hasStock = (v) =>
      (v.inventory_balances || []).reduce(
        (s, b) => s + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
        0
      ) > 0;

    // 1. Exact match for all currently selected attribute axes
    const exactAll = product.activeVariants.filter((v) =>
      Object.entries(desired).every(([aId, oKey]) => matchesOption(v, aId, oKey))
    );
    if (exactAll.length > 0) {
      handleSelectVariant(exactAll.find(hasStock) || exactAll[0]);
      return;
    }

    // 2. Fallback: first available variant carrying the newly clicked option
    const matchingClicked = product.activeVariants.filter((v) =>
      matchesOption(v, attributeId, optionKey)
    );
    if (matchingClicked.length > 0) {
      handleSelectVariant(matchingClicked.find(hasStock) || matchingClicked[0]);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
        <LoadingSkeleton rows={8} />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-10 sm:px-6 lg:px-8">
        {error ? (
          <ErrorBanner message={error} onRetry={loadProduct} />
        ) : (
          <EmptyState
            title="Product not found"
            description="This product may be archived, inactive, or removed."
            action={
              <Link to="/shop">
                <Button size="sm">Browse Catalog</Button>
              </Link>
            }
          />
        )}
      </div>
    );
  }

  const mrp = Number(selectedVariant?.mrp ?? product.mrp ?? 0);
  const price = Number(selectedVariant?.selling_price ?? product.selling_price ?? 0);
  const discountPct = calculateDiscountPercent(mrp, price);

  const variantStock = selectedVariant
    ? (selectedVariant.inventory_balances || []).reduce(
        (sum, b) => sum + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
        0
      )
    : product.activeVariants.length === 0
    ? 50
    : 0;
  const isAvailable = variantStock > 0;

  const activeTaxRate = (product.tax_categories?.tax_rates || []).find((r) => r.is_active) || null;
  const approvedReviews = (product.product_reviews || []).filter((r) => r.is_approved);
  const wishlisted = isWishlisted(product.id);

  const handleAddToCart = async (goToCheckout = false) => {
    const ok = await addItem({
      productId: product.id,
      variantId: selectedVariant?.id || null,
      quantity,
      maxStock: variantStock,
    });
    if (ok && goToCheckout) {
      navigate('/checkout');
    }
  };

  const handleCheckPincode = async (e) => {
    e.preventDefault();
    const cleanPin = String(pincode || '').trim();
    if (!validatePincode(cleanPin)) {
      setPincodeStatus({ ok: false, message: 'Enter a valid 6-digit Indian pincode.' });
      return;
    }
    setCheckingPincode(true);
    try {
      const res = await checkPincodeDelivery(cleanPin);
      const estimate = computeDeliveryEstimate({
        pincode: cleanPin,
        pincodeRecord: res?.pincodeRecord || null,
        activeZones: res?.activeZones || [],
        activeRules: res?.activeRules || [],
        storefrontSettings: res?.storefrontSettings || storeSettings || null,
        orderSubtotal: price * quantity,
      });

      if (estimate.serviceable === false) {
        setPincodeStatus({
          ok: false,
          message: `Delivery is currently unavailable to ${cleanPin}${
            estimate.regionLabel ? ` (${estimate.regionLabel})` : ''
          }.`,
        });
      } else if (estimate.serviceable === true) {
        const locationText =
          [estimate.city, estimate.state].filter(Boolean).join(', ') ||
          estimate.zoneName ||
          cleanPin;
        const chargeText =
          estimate.matchingRule != null
            ? estimate.chargeAmount > 0
              ? ` · Shipping ₹${estimate.chargeAmount}`
              : ' · Free Delivery'
            : '';
        const cutoffNote = estimate.dispatchesNextWorkingDay
          ? ' · Dispatches next working day'
          : ' · Order before 2 PM IST for same-day dispatch';
        setPincodeStatus({
          ok: true,
          message: `Deliverable to ${locationText}${
            estimate.daysLabel ? ` · Estimated ${estimate.daysLabel} (by ${estimate.estimatedDateLabel})` : ''
          }${chargeText}${estimate.codAvailable ? ' · COD available' : ''}${cutoffNote}`,
        });
      } else {
        setPincodeStatus({
          ok: null,
          message: `Could not verify serviceability for ${cleanPin}.`,
        });
      }
    } catch (err) {
      setPincodeStatus({ ok: false, message: getErrorMessage(err) });
    } finally {
      setCheckingPincode(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    if (!reviewComment.trim()) {
      toast.error('Comment required', 'Please share your experience with this product.');
      return;
    }
    setSubmittingReview(true);
    try {
      const { error: err } = await supabase.rpc('submit_product_review', {
        p_product_id: product.id,
        p_rating: Number(reviewRating),
        p_title: reviewTitle.trim(),
        p_comment: reviewComment.trim(),
      });
      if (err) throw err;
      toast.success('Review submitted');
      setReviewTitle('');
      setReviewComment('');
      loadProduct();
    } catch (err) {
      toast.error('Could not submit review', getErrorMessage(err));
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] space-y-12 px-4 py-6 sm:px-6 lg:px-8">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-textMuted">
        <Link to="/" className="hover:text-textPrimary">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        {product.categories && (
          <>
            <Link to={`/category/${product.categories.slug}`} className="hover:text-textPrimary">
              {product.categories.name}
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
          </>
        )}
        <span className="font-medium text-textPrimary">{product.title}</span>
      </nav>

      {/* Main Split: Gallery & Purchase Details */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Gallery */}
        <div className="lg:col-span-6">
          <div className="flex flex-col-reverse gap-3 sm:flex-row">
            {variantImages.length > 1 && (
              <div className="flex gap-2 overflow-x-auto sm:w-20 sm:flex-col">
                {variantImages.map((img) => {
                  const selected = (activeImageUrl || product.primaryImage) === img.public_url;
                  return (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageUrl(img.public_url)}
                      className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-surface2 transition-colors sm:h-20 sm:w-20 ${
                        selected ? 'border-accent' : 'border-border hover:border-borderStrong'
                      }`}
                    >
                      <img
                        src={img.public_url}
                        alt={img.alt_text || product.title}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}

            <div className="relative flex-1 overflow-hidden rounded-2xl border border-border bg-surface1">
              {activeImageUrl || product.primaryImage ? (
                <>
                  <img
                    src={activeImageUrl || product.primaryImage}
                    alt={product.title}
                    className="aspect-square w-full object-contain p-4"
                  />
                  <button
                    type="button"
                    onClick={() => setZoomOpen(true)}
                    aria-label="Zoom product image"
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface1/90 px-2.5 py-1.5 text-xs font-medium text-textPrimary hover:border-accent"
                  >
                    <ZoomIn className="h-3.5 w-3.5" /> Zoom
                  </button>
                </>
              ) : (
                <div className="flex aspect-square items-center justify-center text-sm text-textMuted">
                  No product images uploaded yet
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Purchase Panel */}
        <div className="space-y-5 lg:col-span-6">
          <div>
            {product.brands && (
              <Link
                to={`/brands/${product.brands.slug}`}
                className="text-xs font-semibold uppercase tracking-wider text-accent hover:underline"
              >
                {product.brands.name}
              </Link>
            )}
            <h1 className="mt-1 font-display text-2xl font-bold text-textPrimary sm:text-3xl">
              {product.title}
            </h1>
            {product.summary && (
              <p className="mt-2 text-sm text-textSecondary">{product.summary}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-3">
              {product.reviewCount > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 py-1 text-xs font-semibold tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-gold text-gold" />
                  {product.averageRating} ({product.reviewCount} review{product.reviewCount > 1 ? 's' : ''})
                </span>
              )}
              <Badge tone={isAvailable ? 'success' : 'danger'}>
                {isAvailable ? `In Stock (${variantStock} available)` : 'Out of Stock'}
              </Badge>
              <span className="font-mono text-xs text-textMuted">
                SKU: {selectedVariant?.sku || product.sku || '—'}
              </span>
            </div>
          </div>

          {/* Pricing Block */}
          <div className="rounded-xl border border-border bg-surface1 p-4">
            <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
              <span className="font-display text-3xl font-extrabold text-textPrimary">
                {formatINR(price)}
              </span>
              {discountPct > 0 && (
                <>
                  <span className="text-base text-textMuted line-through">{formatINR(mrp)}</span>
                  <Badge tone="accent">{discountPct}% OFF</Badge>
                </>
              )}
            </div>
            <p className="mt-1.5 text-xs text-textMuted">
              {activeTaxRate
                ? `Configured GST (${product.tax_categories?.name}${
                    product.tax_categories?.hsn_sac_code
                      ? ` · HSN ${product.tax_categories.hsn_sac_code}`
                      : ''
                  }): ${activeTaxRate.gst_percentage}% (CGST ${activeTaxRate.cgst_percentage}% + SGST ${activeTaxRate.sgst_percentage}% / IGST ${activeTaxRate.igst_percentage}%)`
                : 'INR pricing · Tax classification configured per product'}
            </p>
          </div>

          {/* Dynamic Variant Selectors (multi-axis grouped by Color/Size/etc. when attributes exist) */}
          {product.activeVariants.length > 1 && (
            <div className="space-y-3">
              {attributeAxes.length > 0 ? (
                attributeAxes.map((axis) => {
                  const activeOptKey = selectedAttributeMap[axis.attributeId];
                  const activeOpt = axis.options.find((o) => o.optionKey === activeOptKey);
                  return (
                    <div key={axis.attributeId} className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                        {axis.name}:{' '}
                        <span className="text-textPrimary">
                          {activeOpt?.label || selectedVariant?.variant_name}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {axis.options.map((opt) => {
                          const isSel = opt.optionKey === activeOptKey;
                          return (
                            <button
                              key={opt.optionKey}
                              type="button"
                              onClick={() =>
                                handleSelectAttributeOption(axis.attributeId, opt.optionKey)
                              }
                              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                                isSel
                                  ? 'border-accent bg-accentSoft text-accent'
                                  : !opt.hasStock
                                  ? 'border-border bg-surface2 text-textMuted opacity-70'
                                  : 'border-border bg-surface1 text-textPrimary hover:border-borderStrong'
                              }`}
                            >
                              {opt.swatchHex && (
                                <span
                                  className="h-3.5 w-3.5 rounded-full border border-borderStrong"
                                  style={{ backgroundColor: opt.swatchHex }}
                                />
                              )}
                              <span>{opt.label}</span>
                              {!opt.hasStock && <span className="text-[10px] text-danger">(Out)</span>}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-wider text-textSecondary">
                    Select Variant: <span className="text-textPrimary">{selectedVariant?.variant_name}</span>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {product.activeVariants.map((variant) => {
                      const stock = (variant.inventory_balances || []).reduce(
                        (s, b) =>
                          s + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
                        0
                      );
                      const isSel = selectedVariant?.id === variant.id;
                      return (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => handleSelectVariant(variant)}
                          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                            isSel
                              ? 'border-accent bg-accentSoft text-accent'
                              : stock <= 0
                              ? 'border-border bg-surface2 text-textMuted opacity-70'
                              : 'border-border bg-surface1 text-textPrimary hover:border-borderStrong'
                          }`}
                        >
                          <span>{variant.variant_name}</span>
                          {stock <= 0 && <span className="text-[10px] text-danger">(Out)</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Quantity & Actions */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex h-11 items-center rounded-[10px] border border-border bg-surface1">
              <button
                type="button"
                aria-label="Decrease quantity"
                disabled={!isAvailable || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3 text-textSecondary hover:text-textPrimary disabled:opacity-40"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-10 text-center text-sm font-semibold tabular-nums">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                disabled={!isAvailable || quantity >= variantStock}
                onClick={() => setQuantity((q) => Math.min(variantStock, q + 1))}
                className="px-3 text-textSecondary hover:text-textPrimary disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <Button
              size="lg"
              disabled={!isAvailable}
              onClick={() => handleAddToCart(false)}
              className="flex-1 min-w-[160px]"
            >
              <span className="inline-flex items-center gap-2">
                <ShoppingBag className="h-4 w-4" /> Add to Cart
              </span>
            </Button>

            <Button
              size="lg"
              variant="secondary"
              disabled={!isAvailable}
              onClick={() => handleAddToCart(true)}
            >
              Buy Now
            </Button>

            <Button
              size="lg"
              variant={wishlisted ? 'primary' : 'secondary'}
              onClick={() => toggleWishlist(product.id, selectedVariant?.id || null)}
              aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            >
              <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} />
            </Button>
          </div>

          {/* Pincode Delivery Checker */}
          <div className="rounded-xl border border-border bg-surface1 p-4">
            <form onSubmit={handleCheckPincode} className="flex flex-wrap items-end gap-2.5">
              <div className="flex-1 min-w-[180px]">
                <Input
                  id="pdp-pincode"
                  label="Check Delivery Availability"
                  placeholder="Enter 6-digit pincode (e.g. 560001)"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                />
              </div>
              <Button type="submit" variant="secondary" loading={checkingPincode}>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-accent" /> Check
                </span>
              </Button>
            </form>
            {pincodeStatus && (
              <p
                className={`mt-2 text-xs font-medium ${
                  pincodeStatus.ok === true
                    ? 'text-success'
                    : pincodeStatus.ok === false
                    ? 'text-danger'
                    : 'text-textSecondary'
                }`}
              >
                {pincodeStatus.message}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-textSecondary">
              <span className="inline-flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5 text-accent" />
                {storeSettings?.returns_enabled === false
                  ? 'Returns disabled by store settings'
                  : product.is_returnable === false
                  ? 'Non-returnable item'
                  : `${Number(
                      product.return_window_days_override ??
                        storeSettings?.return_window_days ??
                        7
                    )}-day return policy`}
              </span>
              <Link to="/return-policy" className="text-accent hover:underline">
                View Return Policy
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Description & Specifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-border bg-surface1 p-6 lg:col-span-7">
          <h2 className="font-display text-lg font-bold text-textPrimary">Product Overview</h2>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-textSecondary">
            {product.description || product.summary || 'No extended description provided.'}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-surface1 p-6 lg:col-span-5">
          <h2 className="font-display text-lg font-bold text-textPrimary">Specifications</h2>
          <dl className="mt-3 divide-y divide-border text-xs">
            <div className="flex justify-between py-2">
              <dt className="text-textMuted">Category</dt>
              <dd className="font-medium text-textPrimary">{product.categories?.name || '—'}</dd>
            </div>
            {product.subcategory && (
              <div className="flex justify-between py-2">
                <dt className="text-textMuted">Subcategory</dt>
                <dd className="font-medium text-textPrimary">{product.subcategory.name}</dd>
              </div>
            )}
            <div className="flex justify-between py-2">
              <dt className="text-textMuted">Brand</dt>
              <dd className="font-medium text-textPrimary">{product.brands?.name || 'Generic'}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt className="text-textMuted">SKU</dt>
              <dd className="font-mono text-textPrimary">{selectedVariant?.sku || product.sku || '—'}</dd>
            </div>
            {product.weight_grams != null && (
              <div className="flex justify-between py-2">
                <dt className="text-textMuted">Weight</dt>
                <dd className="font-medium text-textPrimary">{product.weight_grams} g</dd>
              </div>
            )}
            {(selectedVariant?.variant_attribute_values || []).map((vav) => (
              <div key={vav.id} className="flex justify-between py-2">
                <dt className="text-textMuted">{vav.attributes?.name}</dt>
                <dd className="font-medium text-textPrimary">
                  {vav.attribute_options?.label || vav.custom_value}
                </dd>
              </div>
            ))}
            {mergedSpecs.map((spec) => (
              <div key={spec.key} className="flex justify-between gap-4 py-2">
                <dt className="text-textMuted">{spec.key}</dt>
                <dd className="text-right font-medium text-textPrimary">{spec.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Ratings & Reviews */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-border bg-surface1 p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-textPrimary">
              Customer Reviews ({approvedReviews.length})
            </h2>
            {product.reviewCount > 0 && (
              <span className="inline-flex items-center gap-1.5 text-sm font-bold text-textPrimary">
                <Star className="h-4 w-4 fill-gold text-gold" /> {product.averageRating} / 5
              </span>
            )}
          </div>

          {approvedReviews.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                title="No reviews yet"
                description="Be the first verified customer to review this product."
              />
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {approvedReviews.map((rev) => (
                <li key={rev.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-surface2 px-2 py-0.5 text-xs font-bold text-gold">
                        {rev.rating} <Star className="h-3 w-3 fill-gold" />
                      </span>
                      <span className="text-sm font-semibold text-textPrimary">
                        {rev.title || rev.reviewer_name}
                      </span>
                      {rev.is_verified_purchase && (
                        <Badge tone="success">
                          <CheckCircle2 className="h-3 w-3" /> Verified Purchase
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-textMuted">{formatDate(rev.created_at)}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-textSecondary">{rev.comment}</p>
                  <p className="mt-1 text-[11px] text-textMuted">By {rev.reviewer_name}</p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-surface1 p-6 lg:col-span-5">
          <h3 className="font-display text-base font-bold text-textPrimary">Write a Review</h3>
          {!user ? (
            <div className="mt-4 space-y-3 text-xs text-textSecondary">
              <p>Sign in to submit or update your review for this product.</p>
              <Link to="/login">
                <Button size="sm" variant="secondary">
                  Sign In to Review
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmitReview} className="mt-4 space-y-4">
              <div>
                <label className="text-xs font-semibold uppercase tracking-wide text-textSecondary">
                  Rating
                </label>
                <div className="mt-1.5 flex gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setReviewRating(star)}
                      aria-label={`${star} stars`}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                        reviewRating >= star
                          ? 'border-gold bg-gold/15 text-gold'
                          : 'border-border bg-surface2 text-textMuted'
                      }`}
                    >
                      {star}★
                    </button>
                  ))}
                </div>
              </div>
              <Input
                id="rev-title"
                label="Headline (optional)"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
              />
              <Textarea
                id="rev-comment"
                label="Your Review"
                required
                rows={3}
                placeholder="Share build quality, sizing, or delivery impressions..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />
              <Button type="submit" size="sm" loading={submittingReview}>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4" /> Submit Review
                </span>
              </Button>
            </form>
          )}
        </div>
      </section>

      {/* Related Products */}
      {product.relatedProducts?.length > 0 && (
        <section>
          <h2 className="mb-5 font-display text-xl font-bold text-textPrimary">Related Products</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {product.relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}

      {/* Image Zoom Lightbox */}
      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title={product.title}
        maxWidth="max-w-3xl"
      >
        <div className="flex items-center justify-center bg-surface2 rounded-xl p-4">
          <img
            src={activeImageUrl || product.primaryImage}
            alt={product.title}
            className="max-h-[70vh] w-auto object-contain"
          />
        </div>
      </Modal>
    </div>
  );
}
