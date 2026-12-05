import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase, getErrorMessage } from '../lib/supabase';
import { computeProductSummary } from '../features/store/storeService';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

const WishlistContext = createContext(null);

export function WishlistProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadWishlist = useCallback(async () => {
    if (!supabase || !user) {
      setItems([]);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('wishlists')
        .select(
          `
          id, product_id, variant_id, created_at,
          product:products(
            id, title, slug, mrp, selling_price, status, moderation_status, is_archived,
            brands(name),
            product_images(public_url, is_primary, sort_order),
            product_variants(
              id, sku, variant_name, mrp, selling_price, is_default, is_active, is_archived,
              inventory_balances(quantity_on_hand, reserved_quantity)
            ),
            product_reviews(rating, is_approved)
          )
        `
        )
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      setItems(
        (data || [])
          .filter((row) => row.product)
          .map((row) => ({
            ...row,
            productSummary: computeProductSummary(row.product),
          }))
      );
    } catch (err) {
      toast.error('Failed to load wishlist', getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user, toast]);

  useEffect(() => {
    loadWishlist();
  }, [loadWishlist]);

  const productIds = useMemo(() => new Set(items.map((i) => i.product_id)), [items]);

  const toggleWishlist = useCallback(
    async (productId, variantId = null) => {
      if (!user) {
        toast.info('Sign in required', 'Sign in to save items to your wishlist.');
        navigate('/login');
        return;
      }
      try {
        if (productIds.has(productId)) {
          const { error } = await supabase
            .from('wishlists')
            .delete()
            .eq('user_id', user.id)
            .eq('product_id', productId);
          if (error) throw error;
          toast.success('Removed from wishlist');
        } else {
          const { error } = await supabase.from('wishlists').upsert(
            {
              user_id: user.id,
              product_id: productId,
              variant_id: variantId || null,
            },
            { onConflict: 'user_id,product_id' }
          );
          if (error) throw error;
          toast.success('Saved to wishlist');
        }
        await loadWishlist();
      } catch (err) {
        toast.error('Wishlist update failed', getErrorMessage(err));
      }
    },
    [user, productIds, loadWishlist, navigate, toast]
  );

  const removeFromWishlist = useCallback(
    async (productId) => {
      if (!user) return;
      try {
        const { error } = await supabase
          .from('wishlists')
          .delete()
          .eq('user_id', user.id)
          .eq('product_id', productId);
        if (error) throw error;
        await loadWishlist();
        toast.success('Removed from wishlist');
      } catch (err) {
        toast.error('Failed to remove item', getErrorMessage(err));
      }
    },
    [user, loadWishlist, toast]
  );

  const value = useMemo(
    () => ({
      items,
      loading,
      count: items.length,
      isWishlisted: (productId) => productIds.has(productId),
      toggleWishlist,
      removeFromWishlist,
      refreshWishlist: loadWishlist,
    }),
    [items, loading, productIds, toggleWishlist, removeFromWishlist, loadWishlist]
  );

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider');
  return ctx;
}
