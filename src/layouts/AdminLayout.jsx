import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Menu,
  Moon,
  Search,
  Sun,
  X,
} from 'lucide-react';
import { ADMIN_NAV_GROUPS } from '../config/navigation';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { supabase } from '../lib/supabase';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';
import { Badge, statusToTone } from '../components/ui/Badge';

export function AdminLayout() {
  const { profile, roleCode, roleName, hasPermission, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [quickJump, setQuickJump] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileOpen(false);
    document.title = 'Trendzo Admin — Marketplace Operations';
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    async function fetchUnreadNotifications() {
      if (!supabase) return;
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('is_read', false);
      if (active && !error && typeof count === 'number') {
        setUnreadCount(count);
      }
    }
    fetchUnreadNotifications();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const visibleGroups = useMemo(() => {
    return ADMIN_NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || hasPermission(item.permission)),
    })).filter((group) => group.items.length > 0);
  }, [hasPermission]);

  const flatItems = useMemo(() => visibleGroups.flatMap((g) => g.items), [visibleGroups]);

  const handleQuickJumpSubmit = (e) => {
    e.preventDefault();
    const q = quickJump.trim().toLowerCase();
    if (!q) return;
    const match = flatItems.find((item) => item.label.toLowerCase().includes(q));
    if (match) {
      navigate(match.to);
      setQuickJump('');
    }
  };

  const renderNavContent = (isCollapsed = false) => (
    <nav aria-label="Admin navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
      {visibleGroups.map((group) => (
        <div key={group.id}>
          {!isCollapsed && (
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-textMuted">
              {group.label}
            </p>
          )}
          <ul className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    title={isCollapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-accentSoft text-accent border border-accent/25'
                          : 'text-textSecondary hover:bg-surface3 hover:text-textPrimary border border-transparent'
                      } ${isCollapsed ? 'justify-center' : ''}`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-bg text-textPrimary">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-border bg-surface1 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        } shrink-0`}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <Link to="/admin" aria-label="Trendzo Admin Home">
            <TrenzoLogo compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="rounded-lg p-1.5 text-textMuted hover:bg-surface3 hover:text-textPrimary"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>
        {renderNavContent(collapsed)}
        <div className="border-t border-border p-3">
          {!collapsed && (
            <div className="rounded-lg bg-surface2 px-3 py-2 text-xs text-textMuted">
              <p className="font-semibold text-textSecondary">Phase 1 Admin</p>
              <p className="mt-0.5">INR · Pan-India · RLS Enforced</p>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface1">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <TrenzoLogo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-textMuted hover:bg-surface3 hover:text-textPrimary"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavContent(false)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface1/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg p-2 text-textSecondary hover:bg-surface3 hover:text-textPrimary md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form onSubmit={handleQuickJumpSubmit} className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-textMuted" />
              <input
                type="search"
                value={quickJump}
                onChange={(e) => setQuickJump(e.target.value)}
                list="admin-quick-nav"
                placeholder="Quick jump (e.g. Products, Orders)..."
                aria-label="Quick navigation search"
                className="h-9 w-64 rounded-lg border border-border bg-surface2 pl-9 pr-3 text-xs text-textPrimary placeholder:text-textMuted focus:border-accent focus:outline-none lg:w-80"
              />
              <datalist id="admin-quick-nav">
                {flatItems.map((item) => (
                  <option key={item.to} value={item.label} />
                ))}
              </datalist>
            </form>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Theme Switch */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 text-xs font-medium text-textSecondary hover:bg-surface3 hover:text-textPrimary"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            {/* Real Notifications Indicator */}
            <Link
              to="/admin/notifications"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface2 text-textSecondary hover:bg-surface3 hover:text-textPrimary"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-accentText tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </Link>

            {/* Admin Profile & Sign Out */}
            <div className="flex items-center gap-2.5 border-l border-border pl-3">
              <div className="hidden text-right sm:block">
                <p className="text-xs font-semibold text-textPrimary">
                  {profile?.full_name || profile?.email || 'Admin User'}
                </p>
                <div className="mt-0.5 flex justify-end">
                  <Badge tone={statusToTone(roleCode)}>{roleName || roleCode}</Badge>
                </div>
              </div>
              <button
                type="button"
                onClick={signOut}
                aria-label="Sign out"
                title="Sign out"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 text-xs font-medium text-textSecondary hover:border-danger/50 hover:text-danger"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden lg:inline">Sign out</span>
              </button>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
