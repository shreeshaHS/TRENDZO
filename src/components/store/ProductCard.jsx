import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Star } from 'lucide-react';
import { calculateDiscountPercent, formatINR } from '../../lib/formatters';
import { useCart } from '../../hooks/useCart';
import { useWishlist } from '../../hooks/useWishlist';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';

export function ProductCard({ product }) {
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();

  const defaultVariant = product.defaultVariant;
  const mrp = Number(defaultVariant?.mrp ?? product.mrp ?? 0);
  const price = Number(defaultVariant?.selling_price ?? product.selling_price ?? 0);
  const discountPct = calculateDiscountPercent(mrp, price);
  const wishlisted = isWishlisted(product.id);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const variantStock = defaultVariant
      ? (defaultVariant.inventory_balances || []).reduce(
          (sum, b) => sum + Math.max(0, Number(b.quantity_on_hand || 0) - Number(b.reserved_quantity || 0)),
          0
        )
      : product.inStock
      ? 50
      : 0;
    await addItem({
      productId: product.id,
      variantId: defaultVariant?.id || null,
      quantity: 1,
      maxStock: variantStock,
    });
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-border bg-surface1 transition-colors duration-200 hover:border-borderStrong">
      <Link to={`/product/${product.slug}`} className="relative block aspect-square overflow-hidden bg-surface2">
        {product.primaryImage ? (
          <img
            src={product.primaryImage}
            alt={product.title}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-xs font-medium text-textMuted">
            No image available
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {discountPct > 0 && <Badge tone="accent">{discountPct}% OFF</Badge>}
          {!product.inStock && <Badge tone="danger">Out of Stock</Badge>}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(product.id, defaultVariant?.id || null);
          }}
          aria-label={wishlisted ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
          className={`absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
            wishlisted
              ? 'border-accent bg-accent text-accentText'
              : 'border-border bg-surface1/90 text-textSecondary hover:border-accent hover:text-accent'
          }`}
        >
          <Heart className={`h-4 w-4 ${wishlisted ? 'fill-current' : ''}`} />
        </button>
      </Link>

      <div className="flex flex-1 flex-col p-3.5">
        <div className="flex items-center justify-between gap-2 text-[11px] text-textMuted">
          <span className="truncate font-medium uppercase tracking-wider">
            {product.brands?.name || product.categories?.name || 'Trendzo'}
          </span>
          {product.reviewCount > 0 && (
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-textSecondary tabular-nums">
              <Star className="h-3 w-3 fill-gold text-gold" aria-hidden="true" />
              {product.averageRating} ({product.reviewCount})
            </span>
          )}
        </div>

        <Link
          to={`/product/${product.slug}`}
          className="mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm font-semibold text-textPrimary hover:text-accent"
        >
          {product.title}
        </Link>

        <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
          <span className="font-display text-base font-bold text-textPrimary">
            {formatINR(price)}
          </span>
          {discountPct > 0 && (
            <span className="text-xs text-textMuted line-through">{formatINR(mrp)}</span>
          )}
        </div>

        <div className="mt-auto pt-3">
          {product.activeVariants.length > 1 ? (
            <Link to={`/product/${product.slug}`} className="block">
              <Button variant="secondary" size="sm" className="w-full">
                Select Options
              </Button>
            </Link>
          ) : (
            <Button
              size="sm"
              className="w-full"
              disabled={!product.inStock}
              onClick={handleQuickAdd}
            >
              <span className="inline-flex items-center gap-1.5">
                <ShoppingBag className="h-3.5 w-3.5" />
                {product.inStock ? 'Add to Cart' : 'Unavailable'}
              </span>
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}
