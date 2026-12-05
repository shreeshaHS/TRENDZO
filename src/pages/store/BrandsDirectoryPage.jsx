import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { fetchCatalogProducts, fetchPublicBrands } from '../../features/store/storeService';
import { getErrorMessage } from '../../lib/supabase';
import { ProductCard } from '../../components/store/ProductCard';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

export function BrandsDirectoryPage() {
  const { slug } = useParams();
  const [brands, setBrands] = useState([]);
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadBrands = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchPublicBrands();
      setBrands(list);
      if (slug) {
        const match = list.find((b) => b.slug === slug);
        if (match) {
          const res = await fetchCatalogProducts({ brandIds: [match.id], pageSize: 24 });
          setProducts(res.items);
        } else {
          setProducts([]);
        }
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    loadBrands();
  }, [loadBrands]);

  const selectedBrand = useMemo(
    () => (slug ? brands.find((b) => b.slug === slug) || null : null),
    [brands, slug]
  );

  const filteredBrands = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return brands;
    return brands.filter((b) => b.name.toLowerCase().includes(q));
  }, [brands, search]);

  if (slug) {
    return (
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
        <Link to="/brands" className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-textSecondary hover:text-accent">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to all brands
        </Link>

        {error ? (
          <ErrorBanner message={error} onRetry={loadBrands} />
        ) : loading ? (
          <LoadingSkeleton rows={5} />
        ) : !selectedBrand ? (
          <EmptyState
            title="Brand not found"
            description="This brand may be inactive or unavailable."
            action={
              <Link to="/brands">
                <Button size="sm">View All Brands</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-border bg-surface1 p-6">
              {selectedBrand.logo_url ? (
                <img
                  src={selectedBrand.logo_url}
                  alt={selectedBrand.name}
                  className="h-16 w-28 rounded-xl border border-border bg-white object-contain p-2"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-accentSoft text-xl font-bold text-accent">
                  {selectedBrand.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="font-display text-2xl font-bold text-textPrimary">{selectedBrand.name}</h1>
                {selectedBrand.description && (
                  <p className="mt-1 max-w-2xl text-sm text-textSecondary">{selectedBrand.description}</p>
                )}
              </div>
            </div>

            {products.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface1">
                <EmptyState
                  title={`No active products for ${selectedBrand.name}`}
                  description="Check back soon for new listings."
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-textPrimary">Marketplace Brands</h1>
          <p className="mt-1 text-xs text-textMuted">Browse products by official manufacturer or brand</p>
        </div>
        <div className="relative w-full max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-textMuted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search brands..."
            aria-label="Search brands"
            className="h-9 w-full rounded-lg border border-border bg-surface1 pl-9 pr-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
          />
        </div>
      </div>

      {error ? (
        <ErrorBanner message={error} onRetry={loadBrands} />
      ) : loading ? (
        <LoadingSkeleton rows={4} />
      ) : filteredBrands.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface1">
          <EmptyState title="No brands found" description="Add brands in Admin → Catalog → Brands." />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {filteredBrands.map((b) => (
            <Link
              key={b.id}
              to={`/brands/${b.slug}`}
              className="flex items-center gap-4 rounded-xl border border-border bg-surface1 p-4 transition-colors hover:border-accent"
            >
              {b.logo_url ? (
                <img
                  src={b.logo_url}
                  alt={b.name}
                  className="h-12 w-16 shrink-0 rounded-lg border border-border bg-white object-contain p-1.5"
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-accentSoft text-sm font-bold text-accent">
                  {b.name.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate font-semibold text-textPrimary">{b.name}</p>
                <p className="mt-0.5 line-clamp-1 text-xs text-textMuted">
                  {b.description || 'Explore products →'}
                </p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
