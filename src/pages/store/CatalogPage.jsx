import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Filter, X } from 'lucide-react';
import {
  fetchCatalogProducts,
  fetchPublicBrands,
  fetchPublicCategories,
} from '../../features/store/storeService';
import { getErrorMessage } from '../../lib/supabase';
import { ProductCard } from '../../components/store/ProductCard';
import { Button } from '../../components/ui/Button';
import { Checkbox } from '../../components/ui/FormFields';
import { EmptyState, ErrorBanner, LoadingSkeleton } from '../../components/ui/StateViews';

export function CatalogPage() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [categories, setCategories] = useState([]);
  const [brands, setBrands] = useState([]);
  const [items, setItems] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const search = searchParams.get('q') || '';
  const sort = searchParams.get('sort') || 'newest';
  const minPrice = searchParams.get('min') || '';
  const maxPrice = searchParams.get('max') || '';
  const inStockOnly = searchParams.get('stock') === '1';
  const minRating = Number(searchParams.get('rating') || 0);
  const selectedBrandsParam = searchParams.get('brands') || '';
  const selectedBrandIds = useMemo(
    () => (selectedBrandsParam ? selectedBrandsParam.split(',').filter(Boolean) : []),
    [selectedBrandsParam]
  );
  const page = Math.max(1, Number(searchParams.get('page') || 1));
  const pageSize = 12;

  useEffect(() => {
    Promise.all([fetchPublicCategories(), fetchPublicBrands()])
      .then(([cats, brs]) => {
        setCategories(cats);
        setBrands(brs);
      })
      .catch(() => {});
  }, []);

  const currentCategory = useMemo(
    () => (slug ? categories.find((c) => c.slug === slug) || null : null),
    [categories, slug]
  );

  const rootCategories = useMemo(() => categories.filter((c) => !c.parent_id), [categories]);
  const childSubcategories = useMemo(() => {
    if (!currentCategory) return [];
    const parentId = currentCategory.parent_id || currentCategory.id;
    return categories.filter((c) => c.parent_id === parentId);
  }, [categories, currentCategory]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let categoryId = '';
      let subcategoryId = '';
      if (currentCategory) {
        if (currentCategory.parent_id) {
          subcategoryId = currentCategory.id;
        } else {
          categoryId = currentCategory.id;
        }
      } else if (searchParams.get('category')) {
        categoryId = searchParams.get('category');
      }

      const res = await fetchCatalogProducts({
        search,
        categoryId,
        subcategoryId,
        brandIds: selectedBrandIds,
        minPrice,
        maxPrice,
        inStockOnly,
        minRating,
        sort,
        page,
        pageSize,
      });
      setItems(res.items);
      setTotalCount(res.totalCount);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [
    currentCategory,
    searchParams,
    search,
    selectedBrandIds,
    minPrice,
    maxPrice,
    inStockOnly,
    minRating,
    sort,
    page,
  ]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const updateParam = (key, val) => {
    const next = new URLSearchParams(searchParams);
    if (val === '' || val === null || val === false || val === 0) {
      next.delete(key);
    } else {
      next.set(key, String(val));
    }
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const toggleBrand = (brandId) => {
    const exists = selectedBrandIds.includes(brandId);
    const updated = exists
      ? selectedBrandIds.filter((id) => id !== brandId)
      : [...selectedBrandIds, brandId];
    updateParam('brands', updated.join(','));
  };

  const clearAllFilters = () => {
    setSearchParams(search ? { q: search } : {});
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  const FilterPanel = (
    <div className="space-y-6">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">
          Categories
        </h3>
        <ul className="mt-2.5 space-y-1.5 text-sm">
          <li>
            <Link
              to="/shop"
              className={`block rounded-lg px-2 py-1 ${
                !currentCategory ? 'bg-accentSoft font-semibold text-accent' : 'text-textSecondary hover:text-textPrimary'
              }`}
            >
              All Categories
            </Link>
          </li>
          {rootCategories.map((c) => (
            <li key={c.id}>
              <Link
                to={`/category/${c.slug}`}
                className={`block rounded-lg px-2 py-1 ${
                  currentCategory?.id === c.id
                    ? 'bg-accentSoft font-semibold text-accent'
                    : 'text-textSecondary hover:text-textPrimary'
                }`}
              >
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>

      {childSubcategories.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">
            Subcategories
          </h3>
          <ul className="mt-2.5 space-y-1 text-xs">
            {childSubcategories.map((sub) => (
              <li key={sub.id}>
                <Link
                  to={`/category/${sub.slug}`}
                  className={`block rounded-lg px-2 py-1.5 ${
                    currentCategory?.id === sub.id
                      ? 'bg-accentSoft font-semibold text-accent'
                      : 'text-textSecondary hover:text-textPrimary'
                  }`}
                >
                  {sub.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">
          Price Range (₹)
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Min"
            aria-label="Minimum price"
            value={minPrice}
            onChange={(e) => updateParam('min', e.target.value)}
            className="h-9 rounded-lg border border-border bg-surface2 px-2.5 text-xs text-textPrimary"
          />
          <input
            type="number"
            min="0"
            placeholder="Max"
            aria-label="Maximum price"
            value={maxPrice}
            onChange={(e) => updateParam('max', e.target.value)}
            className="h-9 rounded-lg border border-border bg-surface2 px-2.5 text-xs text-textPrimary"
          />
        </div>
      </div>

      {brands.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">Brands</h3>
          <div className="mt-2.5 max-h-48 space-y-2 overflow-y-auto pr-1">
            {brands.map((b) => (
              <Checkbox
                key={b.id}
                id={`flt-brand-${b.id}`}
                label={b.name}
                checked={selectedBrandIds.includes(b.id)}
                onChange={() => toggleBrand(b.id)}
              />
            ))}
          </div>
        </div>
      )}

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">
          Availability & Rating
        </h3>
        <div className="mt-2.5 space-y-3">
          <Checkbox
            id="flt-stock"
            label="In stock only"
            checked={inStockOnly}
            onChange={(e) => updateParam('stock', e.target.checked ? '1' : '')}
          />
          <select
            value={minRating}
            onChange={(e) => updateParam('rating', Number(e.target.value))}
            aria-label="Minimum customer rating"
            className="h-9 w-full rounded-lg border border-border bg-surface2 px-2.5 text-xs text-textPrimary"
          >
            <option value={0}>Any rating</option>
            <option value={4}>4★ & above</option>
            <option value={3}>3★ & above</option>
          </select>
        </div>
      </div>

      <Button variant="secondary" size="sm" onClick={clearAllFilters} className="w-full">
        Reset Filters
      </Button>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="mb-4 flex items-center gap-1.5 text-xs text-textMuted">
        <Link to="/" className="hover:text-textPrimary">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link to="/shop" className="hover:text-textPrimary">Shop</Link>
        {currentCategory && (
          <>
            <ChevronRight className="h-3.5 w-3.5" />
            <span className="text-textPrimary font-medium">{currentCategory.name}</span>
          </>
        )}
      </nav>

      {/* Header & Sort Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-textPrimary">
            {search
              ? `Search results for "${search}"`
              : currentCategory
              ? currentCategory.name
              : 'All Marketplace Products'}
          </h1>
          <p className="mt-0.5 text-xs text-textMuted tabular-nums">
            {totalCount} matching product(s)
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {search && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => updateParam('q', '')}
            >
              <span className="inline-flex items-center gap-1">
                <X className="h-3.5 w-3.5" /> Clear Search
              </span>
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            className="lg:hidden"
            onClick={() => setMobileFilterOpen(true)}
          >
            <span className="inline-flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5" /> Filters
            </span>
          </Button>
          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            aria-label="Sort products"
            className="h-9 rounded-lg border border-border bg-surface1 px-3 text-xs font-medium text-textPrimary"
          >
            <option value="newest">Sort: Newest</option>
            <option value="featured">Sort: Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-28 rounded-xl border border-border bg-surface1 p-5">
            {FilterPanel}
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {error ? (
            <ErrorBanner message={error} onRetry={loadProducts} />
          ) : loading ? (
            <LoadingSkeleton rows={6} />
          ) : items.length === 0 ? (
            <div className="rounded-xl border border-border bg-surface1">
              <EmptyState
                title="No products match your criteria"
                description="Try clearing some filters or searching with different keywords."
                action={
                  <Button size="sm" onClick={clearAllFilters}>
                    Reset All Filters
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>

              {totalPages > 1 && (
                <div className="mt-8 flex items-center justify-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onClick={() => updateParam('page', page - 1)}
                  >
                    Previous
                  </Button>
                  <span className="px-3 text-xs text-textSecondary tabular-nums">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={page >= totalPages}
                    onClick={() => updateParam('page', page + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {mobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileFilterOpen(false)}
          />
          <div className="relative z-10 flex w-80 max-w-[85vw] flex-col overflow-y-auto border-r border-border bg-surface1 p-5">
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <h2 className="text-sm font-bold text-textPrimary">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFilterOpen(false)}
                aria-label="Close filters"
                className="rounded-lg p-1 text-textMuted hover:text-textPrimary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {FilterPanel}
          </div>
        </div>
      )}
    </div>
  );
}
