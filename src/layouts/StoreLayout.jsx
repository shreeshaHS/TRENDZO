import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Heart,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  Search,
  ShoppingCart,
  Sun,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useCart } from '../hooks/useCart';
import { useWishlist } from '../hooks/useWishlist';
import { useTheme } from '../hooks/useTheme';
import {
  fetchPublicCategories,
  fetchStorefrontSettings,
  searchSuggestions,
} from '../features/store/storeService';
import { formatINR } from '../lib/formatters';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';

export function StoreLayout() {
  const { user, profile, isAuthorizedAdmin, isAuthorizedStaff, signOut } = useAuth();
  const { summary } = useCart();
  const { count: wishlistCount } = useWishlist();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  const [settings, setSettings] = useState(null);
  const [categories, setCategories] = useState([]);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');
  const [suggestions, setSuggestions] = useState(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchBoxRef = useRef(null);

  useEffect(() => {
    setMobileOpen(false);
    setSearchFocused(false);
    document.title = 'TRENDZO — Everything You Need, All in One Place.';
  }, [location.pathname, location.search]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchStorefrontSettings(), fetchPublicCategories()])
      .then(([s, cats]) => {
        if (!active) return;
        setSettings(s);
        setCategories(cats);
      })
      .catch(() => {
        // Storefront continues gracefully if settings/categories fail to load
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) {
      setSuggestions(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await searchSuggestions(q);
        setSuggestions(res);
      } catch {
        setSuggestions(null);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const rootCategories = useMemo(
    () => categories.filter((c) => !c.parent_id).slice(0, 7),
    [categories]
  );

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchTerm.trim();
    setSearchFocused(false);
    if (q) {
      navigate(`/search?q=${encodeURIComponent(q)}`);
    } else {
      navigate('/shop');
    }
  };

  const hasAnySuggestions =
    suggestions &&
    (suggestions.products.length > 0 ||
      suggestions.categories.length > 0 ||
      suggestions.brands.length > 0);

  return (
    <div className="flex min-h-screen flex-col bg-bg text-textPrimary">
      {/* Top Announcement Strip (from website_settings) */}
      {settings?.announcement_active && settings?.announcement_text && (
        <div className="border-b border-border bg-surface2 px-4 py-1.5 text-center text-xs font-medium text-textSecondary">
          {settings.announcement_text}
        </div>
      )}

      {/* Main Header */}
      <header className="sticky top-0 z-40 border-b border-border bg-surface1/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-textSecondary hover:bg-surface3 hover:text-textPrimary lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link to="/" aria-label="Trendzo Home">
              <TrenzoLogo subtitle="Marketplace" />
            </Link>
          </div>

          {/* Desktop Primary Nav */}
          <nav aria-label="Store navigation" className="hidden items-center gap-5 lg:flex">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `text-sm font-medium transition-colors ${
                  isActive ? 'text-accent' : 'text-textSecondary hover:text-textPrimary'
                }`
              }
            >
              Home
            </NavLink>
            <NavLink
              to="/shop"
              className={({ isActive }) =>
                `text-sm font-medium transition-colors ${
                  isActive ? 'text-accent' : 'text-textSecondary hover:text-textPrimary'
                }`
              }
            >
              Shop All
            </NavLink>
            <NavLink
              to="/brands"
              className={({ isActive }) =>
                `text-sm font-medium transition-colors ${
                  isActive ? 'text-accent' : 'text-textSecondary hover:text-textPrimary'
                }`
              }
            >
              Brands
            </NavLink>
          </nav>

          {/* Desktop Search Bar */}
          <div ref={searchBoxRef} className="relative hidden flex-1 max-w-md md:block">
            <form onSubmit={handleSearchSubmit}>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-textMuted" />
              <input
                type="search"
                value={searchTerm}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products, brands and categories"
                aria-label="Search products, brands and categories"
                className="h-10 w-full rounded-xl border border-border bg-surface2 pl-9 pr-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
              />
            </form>

            {searchFocused && searchTerm.trim().length >= 2 && (
              <div className="absolute left-0 right-0 top-12 z-50 overflow-hidden rounded-xl border border-border bg-surface1 shadow-2xl">
                {!hasAnySuggestions ? (
                  <div className="p-4 text-xs text-textMuted">
                    No quick matches. Press Enter to search full catalog.
                  </div>
                ) : (
                  <div className="max-h-96 overflow-y-auto divide-y divide-border">
                    {suggestions.products.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                          Products
                        </p>
                        {suggestions.products.map((p) => (
                          <Link
                            key={p.id}
                            to={`/product/${p.slug}`}
                            onClick={() => setSearchFocused(false)}
                            className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-surface2"
                          >
                            <span className="truncate text-xs font-medium text-textPrimary">
                              {p.title}
                            </span>
                            <span className="shrink-0 text-xs font-semibold text-accent tabular-nums">
                              {formatINR(p.selling_price)}
                            </span>
                          </Link>
                        ))}
                      </div>
                    )}
                    {suggestions.categories.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                          Categories
                        </p>
                        {suggestions.categories.map((c) => (
                          <Link
                            key={c.id}
                            to={`/category/${c.slug}`}
                            onClick={() => setSearchFocused(false)}
                            className="block rounded-lg px-2 py-1.5 text-xs text-textSecondary hover:bg-surface2 hover:text-textPrimary"
                          >
                            {c.name}
                          </Link>
                        ))}
                      </div>
                    )}
                    {suggestions.brands.length > 0 && (
                      <div className="p-2">
                        <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-textMuted">
                          Brands
                        </p>
                        {suggestions.brands.map((b) => (
                          <Link
                            key={b.id}
                            to={`/brands/${b.slug}`}
                            onClick={() => setSearchFocused(false)}
                            className="block rounded-lg px-2 py-1.5 text-xs text-textSecondary hover:bg-surface2 hover:text-textPrimary"
                          >
                            {b.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Utility Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 text-textSecondary hover:bg-surface3 hover:text-textPrimary"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              to="/wishlist"
              aria-label={`Wishlist (${wishlistCount} items)`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 text-textSecondary hover:bg-surface3 hover:text-textPrimary"
            >
              <Heart className="h-4 w-4" />
              {wishlistCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accentText tabular-nums">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <Link
              to="/cart"
              aria-label={`Shopping cart (${summary.itemCount} items)`}
              className="relative inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 text-xs font-semibold text-textPrimary hover:bg-surface3"
            >
              <ShoppingCart className="h-4 w-4 text-accent" />
              <span className="hidden sm:inline">Cart</span>
              <span className="rounded-full bg-accentSoft px-1.5 py-0.5 text-[10px] font-bold text-accent tabular-nums">
                {summary.itemCount}
              </span>
            </Link>

            {user ? (
              <div className="flex items-center gap-1.5">
                <Link
                  to="/account"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 text-xs font-medium text-textPrimary hover:bg-surface3"
                >
                  <User className="h-4 w-4 text-accent" />
                  <span className="hidden sm:inline max-w-[100px] truncate">
                    {profile?.full_name || 'Account'}
                  </span>
                </Link>
                {isAuthorizedAdmin && (
                  <Link
                    to="/admin"
                    className="inline-flex h-9 items-center rounded-lg border border-accent/40 bg-accentSoft px-2.5 text-xs font-semibold text-accent"
                  >
                    Admin Panel
                  </Link>
                )}
                {!isAuthorizedAdmin && isAuthorizedStaff && (
                  <Link
                    to="/staff"
                    className="inline-flex h-9 items-center rounded-lg border border-accent/40 bg-accentSoft px-2.5 text-xs font-semibold text-accent"
                  >
                    Staff Panel
                  </Link>
                )}
                <button
                  type="button"
                  onClick={signOut}
                  aria-label="Sign out"
                  title="Sign out"
                  className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 text-textSecondary hover:text-danger"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accentText hover:bg-accentHover"
              >
                <User className="h-3.5 w-3.5" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>

        {/* Category Strip (Desktop) */}
        {rootCategories.length > 0 && (
          <div className="hidden border-t border-border/70 bg-surface1 lg:block">
            <div className="mx-auto flex max-w-[1360px] items-center gap-6 overflow-x-auto px-8 py-2 text-xs font-medium text-textSecondary">
              {rootCategories.map((cat) => (
                <NavLink
                  key={cat.id}
                  to={`/category/${cat.slug}`}
                  className={({ isActive }) =>
                    `whitespace-nowrap transition-colors ${
                      isActive ? 'font-semibold text-accent' : 'hover:text-textPrimary'
                    }`
                  }
                >
                  {cat.name}
                </NavLink>
              ))}
            </div>
          </div>
        )}

        {/* Mobile Search Bar */}
        <div className="border-t border-border px-4 py-2 md:hidden">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-textMuted" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search products, brands..."
              aria-label="Mobile product search"
              className="h-9 w-full rounded-lg border border-border bg-surface2 pl-9 pr-3 text-sm text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none"
            />
          </form>
        </div>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface1 p-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <TrenzoLogo subtitle="Marketplace" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-textMuted hover:bg-surface3"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 flex-1 space-y-5 overflow-y-auto">
              <div className="space-y-1">
                <Link to="/" className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface2">
                  Home
                </Link>
                <Link to="/shop" className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface2">
                  Shop All
                </Link>
                <Link to="/brands" className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface2">
                  Brands
                </Link>
                <Link to="/wishlist" className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface2">
                  Wishlist ({wishlistCount})
                </Link>
                <Link to="/cart" className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface2">
                  Cart ({summary.itemCount})
                </Link>
                {user ? (
                  <>
                    <Link to="/account" className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface2">
                      My Account
                    </Link>
                    <Link to="/account/orders" className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-surface2">
                      My Orders
                    </Link>
                  </>
                ) : (
                  <Link to="/login" className="block rounded-lg px-3 py-2 text-sm font-semibold text-accent hover:bg-surface2">
                    Sign In / Register
                  </Link>
                )}
              </div>

              {rootCategories.length > 0 && (
                <div>
                  <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-textMuted">
                    Categories
                  </p>
                  <div className="mt-1.5 space-y-1">
                    {rootCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        to={`/category/${cat.slug}`}
                        className="block rounded-lg px-3 py-1.5 text-sm text-textSecondary hover:bg-surface2 hover:text-textPrimary"
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="mt-16 border-t border-border bg-surface1">
        <div className="mx-auto grid max-w-[1360px] grid-cols-1 gap-8 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4 lg:px-8">
          <div>
            <TrenzoLogo subtitle="Marketplace" />
            <p className="mt-3 text-xs leading-relaxed text-textSecondary">
              {settings?.tagline || 'Everything You Need, All in One Place.'}
            </p>
            <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border bg-surface2 px-3 py-1.5 text-xs text-textSecondary">
              <PackageCheck className="h-4 w-4 text-success" />
              <span>Pan-India Multi-Brand Storefront</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">Shop</h3>
            <ul className="mt-3 space-y-2 text-xs text-textSecondary">
              <li>
                <Link to="/shop" className="hover:text-accent">All Products</Link>
              </li>
              <li>
                <Link to="/brands" className="hover:text-accent">All Brands</Link>
              </li>
              {rootCategories.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link to={`/category/${c.slug}`} className="hover:text-accent">
                    {c.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">
              Customer Account
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-textSecondary">
              <li>
                <Link to="/account" className="hover:text-accent">My Profile</Link>
              </li>
              <li>
                <Link to="/account/orders" className="hover:text-accent">Order History & Tracking</Link>
              </li>
              <li>
                <Link to="/account/addresses" className="hover:text-accent">Saved Addresses</Link>
              </li>
              <li>
                <Link to="/wishlist" className="hover:text-accent">Wishlist</Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-accent">Shopping Cart</Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-textPrimary">
              Support & Legal
            </h3>
            <ul className="mt-3 space-y-2 text-xs text-textSecondary">
              <li>
                <Link to="/return-policy" className="hover:text-accent">Return & Refund Policy</Link>
              </li>
              <li>
                <Link to="/shipping-policy" className="hover:text-accent">Shipping Policy</Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-accent">Privacy Policy</Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-accent">Terms & Conditions</Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-accent">Contact Us</Link>
              </li>
              <li className="pt-1 text-textMuted">
                Currency: {settings?.default_currency || 'INR'} (₹)
              </li>
              {settings?.support_email && <li>Email: {settings.support_email}</li>}
              {settings?.support_phone && <li>Phone: {settings.support_phone}</li>}
              {settings?.platform_legal_name && <li>{settings.platform_legal_name}</li>}
              {settings?.platform_gstin && (
                <li className="font-mono text-[11px] text-textMuted">GSTIN: {settings.platform_gstin}</li>
              )}
              <li className="pt-1">
                <Link to="/staff/login" className="font-semibold text-accent hover:underline">
                  Staff Operations Portal →
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="border-t border-border px-4 py-4 text-center text-xs text-textMuted">
          © {new Date().getFullYear()} {settings?.site_name || 'TRENDZO'}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
