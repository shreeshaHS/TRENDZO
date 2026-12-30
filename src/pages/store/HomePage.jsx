import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  Tag,
  Truck,
} from 'lucide-react';
import {
  fetchHomepageData,
  fetchProductsByIds,
  fetchPublicBrands,
  fetchPublicCategories,
} from '../../features/store/storeService';
import { getErrorMessage } from '../../lib/supabase';
import { ProductCard } from '../../components/store/ProductCard';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

const RECENTLY_VIEWED_KEY = 'trenzo_recently_viewed_v1';

export function HomePage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [banners, setBanners] = useState([]);
  const [promotions, setPromotions] = useState([]);
  const [featured, setFeatured] = useState([]);
  const [newArrivals, setNewArrivals] = useState([]);
  const [recentlyViewed, setRecentlyViewed] = useState([]);
  const [heroIdx, setHeroIdx] = useState(0);

  const loadHome = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [cats, brs, home] = await Promise.all([
        fetchPublicCategories(),
        fetchPublicBrands(),
        fetchHomepageData(),
      ]);
      setCategories(cats.filter((c) => !c.parent_id));
      setBrands(brs);
      setBanners(home.banners);
      setPromotions(home.promotions);
      setFeatured(home.featuredProducts);
      setNewArrivals(home.newArrivals);

      try {
        const rawIds = JSON.parse(localStorage.getItem(RECENTLY_VIEWED_KEY) || '[]');
        if (Array.isArray(rawIds) && rawIds.length > 0) {
          const recent = await fetchProductsByIds(rawIds.slice(0, 4));
          setRecentlyViewed(recent);
        }
      } catch {
        // Ignore invalid localStorage
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  const heroBanners = banners.filter((b) => b.placement === 'homepage_hero');
  const promoBanners = banners.filter((b) => b.placement === 'homepage_promo');
  const activeHero = heroBanners[heroIdx] || null;

  return (
    <div className="mx-auto max-w-[1360px] space-y-14 px-4 py-6 sm:px-6 lg:px-8">
      {error && <ErrorBanner message={error} onRetry={loadHome} />}

      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-2xl border border-border bg-surface1">
        {loading ? (
          <div className="h-[340px] animate-pulse bg-surface2" />
        ) : activeHero ? (
          <div className="grid grid-cols-1 items-center gap-8 p-6 sm:p-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-6">
              <Badge tone="accent">Featured Campaign</Badge>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-5xl">
                {activeHero.title}
              </h1>
              {activeHero.subtitle && (
                <p className="max-w-xl text-sm leading-relaxed text-textSecondary sm:text-base">
                  {activeHero.subtitle}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link to={activeHero.cta_url || '/shop'}>
                  <Button size="lg">
                    <span className="inline-flex items-center gap-2">
                      {activeHero.cta_label || 'Explore Marketplace'}{' '}
                      <ArrowRight className="h-4 w-4" />
                    </span>
                  </Button>
                </Link>
              </div>
            </div>
            <div className="lg:col-span-6">
              {activeHero.desktop_image_url ? (
                <img
                  src={activeHero.desktop_image_url}
                  alt={activeHero.title}
                  className="h-64 w-full rounded-xl object-cover sm:h-80"
                />
              ) : (
                <div className="flex h-64 items-center justify-center rounded-xl border border-border bg-surface2 text-sm text-textMuted sm:h-80">
                  Trendzo Curated Showcase
                </div>
              )}
            </div>

            {heroBanners.length > 1 && (
              <div className="flex items-center justify-between lg:col-span-12">
                <div className="flex gap-1.5">
                  {heroBanners.map((b, i) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setHeroIdx(i)}
                      aria-label={`Show slide ${i + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        i === heroIdx ? 'w-6 bg-accent' : 'w-2 bg-borderStrong'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label="Previous banner"
                    onClick={() =>
                      setHeroIdx((i) => (i - 1 + heroBanners.length) % heroBanners.length)
                    }
                    className="rounded-lg border border-border bg-surface2 p-2 text-textSecondary hover:text-textPrimary"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next banner"
                    onClick={() => setHeroIdx((i) => (i + 1) % heroBanners.length)}
                    className="rounded-lg border border-border bg-surface2 p-2 text-textSecondary hover:text-textPrimary"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 items-center gap-8 p-8 sm:p-12 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <Badge tone="accent">Pan-India Multi-Brand Marketplace</Badge>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-textPrimary sm:text-5xl">
                Everything You Need, All in One Place.
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-textSecondary sm:text-base">
                Discover verified electronics, wearables, fashion, home appliances, gaming gear,
                sports essentials, and furniture from trusted brands across India.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link to="/shop">
                  <Button size="lg">
                    <span className="inline-flex items-center gap-2">
                      Shop All Products <ArrowRight className="h-4 w-4" />
                    </span>
                  </Button>
                </Link>
                <Link to="/brands">
                  <Button variant="secondary" size="lg">
                    Browse Brands
                  </Button>
                </Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 lg:col-span-5">
              {categories.slice(0, 4).map((c) => (
                <Link
                  key={c.id}
                  to={`/category/${c.slug}`}
                  className="rounded-xl border border-border bg-surface2 p-4 transition-colors hover:border-accent"
                >
                  <p className="text-sm font-semibold text-textPrimary">{c.name}</p>
                  <p className="mt-1 text-xs text-accent">Explore →</p>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Shop by Category */}
      <section aria-labelledby="cat-heading">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="cat-heading" className="font-display text-xl font-bold text-textPrimary sm:text-2xl">
              Shop by Category
            </h2>
            <p className="mt-0.5 text-xs text-textMuted">Explore all curated marketplace departments</p>
          </div>
          <Link to="/shop" className="text-xs font-semibold text-accent hover:underline">
            View all products →
          </Link>
        </div>

        {loading ? (
          <LoadingSkeleton rows={2} />
        ) : categories.length === 0 ? (
          <EmptyState title="Categories unavailable" description="Run database setup to seed marketplace categories." />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/category/${cat.slug}`}
                className="group flex flex-col justify-between rounded-xl border border-border bg-surface1 p-4 transition-colors hover:border-accent hover:bg-surface2"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accentSoft text-sm font-bold text-accent">
                  {cat.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="mt-4">
                  <p className="text-sm font-semibold text-textPrimary group-hover:text-accent">
                    {cat.name}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Featured / Trending Products */}
      <section aria-labelledby="featured-heading">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="featured-heading" className="font-display text-xl font-bold text-textPrimary sm:text-2xl">
              Trending & Featured
            </h2>
            <p className="mt-0.5 text-xs text-textMuted">Handpicked live listings from our catalog</p>
          </div>
          <Link to="/shop?sort=featured" className="text-xs font-semibold text-accent hover:underline">
            View featured →
          </Link>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : featured.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface1">
            <EmptyState
              title="No featured products yet"
              description="Mark active products as Featured in the Admin Panel or browse all arrivals below."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        )}
      </section>

      {/* Promotional Campaign Banner & Active Promotions */}
      {(promoBanners.length > 0 || promotions.length > 0) && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {promoBanners.slice(0, 2).map((b) => (
            <div
              key={b.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-accent/30 bg-accentSoft/40 p-6 sm:flex-row sm:items-center"
            >
              <div>
                <Badge tone="accent">Limited-Time Offer</Badge>
                <h3 className="mt-2 font-display text-xl font-bold text-textPrimary">{b.title}</h3>
                {b.subtitle && <p className="mt-1 text-xs text-textSecondary">{b.subtitle}</p>}
              </div>
              <Link to={b.cta_url || '/shop'}>
                <Button size="sm">{b.cta_label || 'Shop Offer'}</Button>
              </Link>
            </div>
          ))}
          {promotions.slice(0, 2).map((promo) => (
            <div
              key={promo.id}
              className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-surface1 p-6 sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-accent" />
                  <Badge tone="warning">{promo.promotion_type.replace(/_/g, ' ')}</Badge>
                </div>
                <h3 className="mt-2 font-display text-lg font-bold text-textPrimary">{promo.name}</h3>
                {promo.description && (
                  <p className="mt-1 text-xs text-textSecondary">{promo.description}</p>
                )}
                {promo.coupons?.code && (
                  <p className="mt-2 text-xs text-textPrimary">
                    Use code:{' '}
                    <span className="rounded bg-surface2 px-2 py-0.5 font-mono font-bold text-accent">
                      {promo.coupons.code}
                    </span>
                  </p>
                )}
              </div>
              <Link to="/shop">
                <Button variant="secondary" size="sm">
                  Shop Deals
                </Button>
              </Link>
            </div>
          ))}
        </section>
      )}

      {/* New Arrivals */}
      <section aria-labelledby="new-heading">
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 id="new-heading" className="font-display text-xl font-bold text-textPrimary sm:text-2xl">
              New Arrivals
            </h2>
            <p className="mt-0.5 text-xs text-textMuted">Latest products added to Trendzo</p>
          </div>
          <Link to="/shop?sort=newest" className="text-xs font-semibold text-accent hover:underline">
            Explore all →
          </Link>
        </div>

        {loading ? (
          <LoadingSkeleton rows={3} />
        ) : newArrivals.length === 0 ? (
          <div className="rounded-xl border border-border bg-surface1">
            <EmptyState
              title="No active products available"
              description="Products published with status Active and Approved in Admin will automatically appear here."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {newArrivals.map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        )}
      </section>

      {/* Featured Brands */}
      {brands.length > 0 && (
        <section aria-labelledby="brands-heading">
          <div className="mb-5 flex items-center justify-between">
            <h2 id="brands-heading" className="font-display text-xl font-bold text-textPrimary sm:text-2xl">
              Featured Brands
            </h2>
            <Link to="/brands" className="text-xs font-semibold text-accent hover:underline">
              All brands →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {brands.slice(0, 6).map((b) => (
              <Link
                key={b.id}
                to={`/brands/${b.slug}`}
                className="flex flex-col items-center justify-center rounded-xl border border-border bg-surface1 p-4 text-center transition-colors hover:border-accent"
              >
                {b.logo_url ? (
                  <img
                    src={b.logo_url}
                    alt={b.name}
                    loading="lazy"
                    className="h-10 w-24 object-contain"
                  />
                ) : (
                  <span className="font-display text-sm font-bold text-textPrimary">{b.name}</span>
                )}
                <span className="mt-2 text-xs text-textMuted">{b.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section aria-labelledby="recent-heading">
          <h2 id="recent-heading" className="mb-5 font-display text-xl font-bold text-textPrimary">
            Recently Viewed
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentlyViewed.map((prod) => (
              <ProductCard key={prod.id} product={prod} />
            ))}
          </div>
        </section>
      )}

      {/* Value / Trust Strip */}
      <section className="grid grid-cols-1 gap-4 rounded-2xl border border-border bg-surface1 p-6 sm:grid-cols-3">
        <div className="flex items-start gap-3">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
          <div>
            <p className="text-sm font-semibold text-textPrimary">Verified Multi-Brand Catalog</p>
            <p className="mt-0.5 text-xs text-textSecondary">
              Transparent INR pricing with MRP and configured GST details.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Truck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
          <div>
            <p className="text-sm font-semibold text-textPrimary">Pan-India Pincode Checker</p>
            <p className="mt-0.5 text-xs text-textSecondary">
              Verify delivery serviceability and estimates before ordering.
            </p>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-gold" />
          <div>
            <p className="text-sm font-semibold text-textPrimary">Trusted Order Tracking</p>
            <p className="mt-0.5 text-xs text-textSecondary">
              Server-validated stock, coupons, and live order status timelines.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
