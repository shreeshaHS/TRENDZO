import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { useWishlist } from '../../hooks/useWishlist';
import { useCart } from '../../hooks/useCart';
import { formatINR } from '../../lib/formatters';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, LoadingSkeleton } from '../../components/ui/StateViews';

export function WishlistPage() {
  const { items, loading, removeFromWishlist } = useWishlist();
  const { addItem } = useCart();

  const handleMoveToCart = async (wishItem) => {
    const prod = wishItem.productSummary;
    const variant =
      prod.activeVariants.find((v) => v.id === wishItem.variant_id) || prod.defaultVariant;
    const stock = variant
      ? (variant.inventory_balances || []).reduce(
          (s, b) => s + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
          0
        )
      : prod.inStock
      ? 50
      : 0;

    const added = await addItem({
      productId: prod.id,
      variantId: variant?.id || null,
      quantity: 1,
      maxStock: stock,
    });
    if (added) {
      await removeFromWishlist(prod.id);
    }
  };

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-textPrimary">My Wishlist</h1>
          <p className="mt-1 text-xs text-textMuted">{items.length} saved item(s)</p>
        </div>
        <Link to="/shop">
          <Button variant="secondary" size="sm">Continue Shopping</Button>
        </Link>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface1">
          <EmptyState
            icon={Heart}
            title="Your wishlist is empty"
            description="Save products while browsing to compare or move them to your cart later."
            action={
              <Link to="/shop">
                <Button size="sm">Explore Products</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((w) => {
            const p = w.productSummary;
            return (
              <div
                key={w.id}
                className="flex flex-col overflow-hidden rounded-xl border border-border bg-surface1"
              >
                <Link to={`/product/${p.slug}`} className="aspect-square bg-surface2">
                  {p.primaryImage ? (
                    <img
                      src={p.primaryImage}
                      alt={p.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-textMuted">
                      No image
                    </div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col p-4">
                  <Link
                    to={`/product/${p.slug}`}
                    className="line-clamp-2 text-sm font-semibold text-textPrimary hover:text-accent"
                  >
                    {p.title}
                  </Link>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="font-display text-base font-bold tabular-nums">
                      {formatINR(p.selling_price)}
                    </span>
                    <Badge tone={p.inStock ? 'success' : 'danger'}>
                      {p.inStock ? 'In Stock' : 'Out of Stock'}
                    </Badge>
                  </div>
                  <div className="mt-auto flex gap-2 pt-4">
                    <Button
                      size="sm"
                      className="flex-1"
                      disabled={!p.inStock}
                      onClick={() => handleMoveToCart(w)}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <ShoppingBag className="h-3.5 w-3.5" /> Move to Cart
                      </span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${p.title}`}
                      onClick={() => removeFromWishlist(p.id)}
                    >
                      <Trash2 className="h-4 w-4 text-danger" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
