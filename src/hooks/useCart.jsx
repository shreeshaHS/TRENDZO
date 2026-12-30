import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase, getErrorMessage } from '../lib/supabase';
import { resolveEffectiveTaxRate } from '../lib/gst';
import { fetchStorefrontSettings } from '../features/store/storeService';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

const CartContext = createContext(null);
const GUEST_CART_KEY = 'trenzo_guest_cart_v1';

function readGuestCart() {
  try {
    const raw = localStorage.getItem(GUEST_CART_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeGuestCart(items) {
  try {
    localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage errors
  }
}

export function CartProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [cartId, setCartId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [gstPricingMode, setGstPricingMode] = useState('inclusive');

  useEffect(() => {
    fetchStorefrontSettings()
      .then((s) => {
        if (s?.gst_pricing_mode === 'exclusive' || s?.gst_pricing_mode === 'inclusive') {
          setGstPricingMode(s.gst_pricing_mode);
        }
      })
      .catch(() => {});
  }, []);

  const hydrateGuestItems = useCallback(async (rawRefs) => {
    if (!supabase || rawRefs.length === 0) return [];
    const productIds = Array.from(new Set(rawRefs.map((r) => r.product_id)));
    const { data: products, error } = await supabase
      .from('products')
      .select(
        `
        id, title, slug, sku, mrp, selling_price, status, moderation_status, is_archived, tax_category_id,
        brands(name),
        tax_categories(hsn_sac_code, tax_rates(gst_percentage, is_active, effective_from, effective_to)),
        product_images(variant_id, public_url, is_primary, sort_order),
        product_variants(
          id, sku, variant_name, mrp, selling_price, is_active, is_archived,
          inventory_balances(quantity_on_hand, reserved_quantity)
        )
      `
      )
      .in('id', productIds);
    if (error) return [];

    const prodMap = Object.fromEntries((products || []).map((p) => [p.id, p]));
    return rawRefs
      .map((ref) => {
        const product = prodMap[ref.product_id];
        if (!product) return null;
        const variant = ref.variant_id
          ? (product.product_variants || []).find((v) => v.id === ref.variant_id) || null
          : null;
        return {
          id: `${ref.product_id}:${ref.variant_id || 'simple'}`,
          product_id: ref.product_id,
          variant_id: ref.variant_id || null,
          quantity: ref.quantity,
          product,
          variant,
        };
      })
      .filter(Boolean);
  }, []);

  const ensureAuthCart = useCallback(async (userId) => {
    const { data: existing, error: selErr } = await supabase
      .from('carts')
      .select('id')
      .eq('user_id', userId)
      .maybeSingle();
    if (selErr) throw selErr;
    if (existing) return existing.id;

    const { data: created, error: insErr } = await supabase
      .from('carts')
      .insert({ user_id: userId })
      .select('id')
      .single();
    if (insErr) throw insErr;
    return created.id;
  }, []);

  const loadCart = useCallback(async () => {
    if (!supabase) {
      setItems([]);
      return;
    }

    if (!user) {
      setCartId(null);
      const guestRefs = readGuestCart();
      if (guestRefs.length === 0) {
        setItems([]);
        return;
      }
      setLoading(true);
      try {
        const hydrated = await hydrateGuestItems(guestRefs);
        setItems(hydrated);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const cId = await ensureAuthCart(user.id);
      setCartId(cId);

      // Merge any guest cart items safely on login
      const guestRefs = readGuestCart();
      if (guestRefs.length > 0) {
        for (const g of guestRefs) {
          let existingQuery = supabase
            .from('cart_items')
            .select('id, quantity')
            .eq('cart_id', cId)
            .eq('product_id', g.product_id);
          existingQuery = g.variant_id
            ? existingQuery.eq('variant_id', g.variant_id)
            : existingQuery.is('variant_id', null);
          const { data: existingRow } = await existingQuery.maybeSingle();

          if (existingRow) {
            await supabase
              .from('cart_items')
              .update({ quantity: Math.min(50, existingRow.quantity + g.quantity) })
              .eq('id', existingRow.id);
          } else {
            await supabase.from('cart_items').insert({
              cart_id: cId,
              product_id: g.product_id,
              variant_id: g.variant_id || null,
              quantity: Math.min(50, g.quantity),
            });
          }
        }
        writeGuestCart([]);
      }

      const { data: rows, error } = await supabase
        .from('cart_items')
        .select(
          `
          id, product_id, variant_id, quantity,
          product:products(
            id, title, slug, sku, mrp, selling_price, status, moderation_status, is_archived, tax_category_id,
            brands(name),
            tax_categories(hsn_sac_code, tax_rates(gst_percentage, is_active, effective_from, effective_to)),
            product_images(variant_id, public_url, is_primary, sort_order),
            product_variants(
              id, sku, variant_name, mrp, selling_price, is_active, is_archived,
              inventory_balances(quantity_on_hand, reserved_quantity)
            )
          ),
          variant:product_variants(
            id, sku, variant_name, mrp, selling_price, is_active, is_archived,
            inventory_balances(quantity_on_hand, reserved_quantity)
          )
        `
        )
        .eq('cart_id', cId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setItems(rows || []);
    } catch (err) {
      toast.error('Unable to load cart', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user, ensureAuthCart, hydrateGuestItems, toast]);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  const enrichedItems = useMemo(() => {
    return items.map((item) => {
      const p = item.product;
      const v = item.variant;
      const images = [...(p?.product_images || [])].sort((a, b) => {
        if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
        return (a.sort_order ?? 0) - (b.sort_order ?? 0);
      });
      const image =
        images.find((img) => item.variant_id && img.variant_id === item.variant_id)?.public_url ||
        images[0]?.public_url ||
        null;
      const unitMrp = Number(v?.mrp ?? p?.mrp ?? 0);
      const unitPrice = Number(v?.selling_price ?? p?.selling_price ?? 0);
      const balances = v?.inventory_balances || [];
      const availableStock = v
        ? balances.reduce(
            (sum, b) => sum + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
            0
          )
        : 0;

      const productActive =
        p && p.status === 'active' && p.moderation_status === 'approved' && !p.is_archived;
      const variantActive = Boolean(v && v.is_active && !v.is_archived);
      const isAvailable = Boolean(productActive && variantActive && availableStock > 0);

      // Configured GST rate (if assigned in tax_categories -> effective active tax_rates)
      const taxRate = resolveEffectiveTaxRate(p?.tax_categories);

      const lineTotal = unitPrice * item.quantity;
      const estimatedTax =
        gstPricingMode === 'inclusive'
          ? taxRate > 0
            ? Number((lineTotal - lineTotal / (1 + taxRate / 100)).toFixed(2))
            : 0
          : Number(((lineTotal * taxRate) / 100).toFixed(2));

      return {
        ...item,
        image,
        unitMrp,
        unitPrice,
        availableStock,
        isAvailable,
        taxRate,
        lineTotal,
        estimatedTax,
      };
    });
  }, [items, gstPricingMode]);

  const summary = useMemo(() => {
    const subtotal = enrichedItems.reduce((sum, i) => sum + (i.isAvailable ? i.lineTotal : 0), 0);
    const estimatedTax = enrichedItems.reduce(
      (sum, i) => sum + (i.isAvailable ? i.estimatedTax : 0),
      0
    );
    const itemCount = enrichedItems.reduce((sum, i) => sum + i.quantity, 0);
    return {
      itemCount,
      subtotal: Number(subtotal.toFixed(2)),
      estimatedTax: Number(estimatedTax.toFixed(2)),
      gstPricingMode,
      hasUnavailableItems: enrichedItems.some((i) => !i.isAvailable || i.quantity > i.availableStock),
    };
  }, [enrichedItems, gstPricingMode]);

  const addItem = useCallback(
    async ({ productId, variantId = null, quantity = 1, maxStock = 50 }) => {
      if (!supabase) return;
      const qty = Math.max(1, Number(quantity) || 1);
      if (maxStock <= 0) {
        toast.error('Out of stock', 'This variant is currently unavailable.');
        return false;
      }

      if (!user) {
        const current = readGuestCart();
        const idx = current.findIndex(
          (i) => i.product_id === productId && (i.variant_id || null) === (variantId || null)
        );
        if (idx >= 0) {
          const nextQty = Math.min(maxStock, 50, current[idx].quantity + qty);
          current[idx] = { ...current[idx], quantity: nextQty };
        } else {
          current.push({
            product_id: productId,
            variant_id: variantId || null,
            quantity: Math.min(maxStock, 50, qty),
          });
        }
        writeGuestCart(current);
        await loadCart();
        toast.success('Added to cart');
        return true;
      }

      try {
        const cId = cartId || (await ensureAuthCart(user.id));
        let query = supabase
          .from('cart_items')
          .select('id, quantity')
          .eq('cart_id', cId)
          .eq('product_id', productId);
        query = variantId ? query.eq('variant_id', variantId) : query.is('variant_id', null);
        const { data: existing } = await query.maybeSingle();

        if (existing) {
          const nextQty = Math.min(maxStock, 50, existing.quantity + qty);
          if (nextQty === existing.quantity && existing.quantity >= maxStock) {
            toast.info('Maximum available stock already in cart');
            return false;
          }
          const { error } = await supabase
            .from('cart_items')
            .update({ quantity: nextQty })
            .eq('id', existing.id);
          if (error) throw error;
        } else {
          const { error } = await supabase.from('cart_items').insert({
            cart_id: cId,
            product_id: productId,
            variant_id: variantId || null,
            quantity: Math.min(maxStock, 50, qty),
          });
          if (error) throw error;
        }
        await loadCart();
        toast.success('Added to cart');
        return true;
      } catch (err) {
        toast.error('Could not add to cart', getErrorMessage(err));
        return false;
      }
    },
    [user, cartId, ensureAuthCart, loadCart, toast]
  );

  const updateQuantity = useCallback(
    async (item, nextQty) => {
      const clamped = Math.max(1, Math.min(item.availableStock || 50, 50, Number(nextQty) || 1));
      if (!user) {
        const current = readGuestCart().map((g) =>
          g.product_id === item.product_id && (g.variant_id || null) === (item.variant_id || null)
            ? { ...g, quantity: clamped }
            : g
        );
        writeGuestCart(current);
        await loadCart();
        return;
      }

      try {
        const { error } = await supabase
          .from('cart_items')
          .update({ quantity: clamped })
          .eq('id', item.id);
        if (error) throw error;
        await loadCart();
      } catch (err) {
        toast.error('Failed to update quantity', getErrorMessage(err));
      }
    },
    [user, loadCart, toast]
  );

  const removeItem = useCallback(
    async (item) => {
      if (!user) {
        const current = readGuestCart().filter(
          (g) =>
            !(g.product_id === item.product_id && (g.variant_id || null) === (item.variant_id || null))
        );
        writeGuestCart(current);
        await loadCart();
        return;
      }

      try {
        const { error } = await supabase.from('cart_items').delete().eq('id', item.id);
        if (error) throw error;
        await loadCart();
        toast.success('Item removed from cart');
      } catch (err) {
        toast.error('Failed to remove item', getErrorMessage(err));
      }
    },
    [user, loadCart, toast]
  );

  const clearCart = useCallback(async () => {
    if (!user) {
      writeGuestCart([]);
      setItems([]);
      return;
    }
    if (!cartId) return;
    try {
      const { error } = await supabase.from('cart_items').delete().eq('cart_id', cartId);
      if (error) throw error;
      setItems([]);
    } catch (err) {
      toast.error('Failed to clear cart', getErrorMessage(err));
    }
  }, [user, cartId, toast]);

  const value = useMemo(
    () => ({
      items: enrichedItems,
      loading,
      summary,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      refreshCart: loadCart,
    }),
    [enrichedItems, loading, summary, addItem, updateQuantity, removeItem, clearCart, loadCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
