import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, ChevronLeft, ChevronRight, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { STAFF_NAV_GROUPS } from '../config/navigation';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { supabase } from '../lib/supabase';
import { TrenzoLogo } from '../components/ui/TrenzoLogo';
import { Badge, statusToTone } from '../components/ui/Badge';

export function StaffLayout() {
  const { profile, roleCode, roleName, isAuthorizedAdmin, hasPermission, signOut } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const location = useLocation();

  useEffect(() => {
    setMobileOpen(false);
    document.title = 'Trendzo Staff — Fulfillment & Support';
  }, [location.pathname]);

  useEffect(() => {
    let active = true;
    async function loadUnread() {
      if (!supabase) return;
      const { count, error } = await supabase
        .from('notifications')
        .select('id', { count: 'exact', head: true })
        .eq('is_read', false);
      if (active && !error && typeof count === 'number') {
        setUnreadCount(count);
      }
    }
    loadUnread();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const visibleGroups = useMemo(() => {
    return STAFF_NAV_GROUPS.map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.permission || hasPermission(item.permission)),
    })).filter((group) => group.items.length > 0);
  }, [hasPermission]);

  const renderNav = (isCollapsed = false) => (
    <nav aria-label="Staff navigation" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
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
      <aside
        className={`hidden md:flex flex-col border-r border-border bg-surface1 transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        } shrink-0`}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <Link to="/staff" aria-label="Trendzo Staff Home">
            <TrenzoLogo compact={collapsed} subtitle="Staff Operations" />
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
        {renderNav(collapsed)}
        {!collapsed && isAuthorizedAdmin && (
          <div className="border-t border-border p-3">
            <Link
              to="/admin"
              className="block rounded-lg border border-border bg-surface2 px-3 py-2 text-center text-xs font-semibold text-accent hover:border-accent"
            >
              Return to Admin Panel →
            </Link>
          </div>
        )}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-border bg-surface1">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <TrenzoLogo subtitle="Staff Operations" />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close menu"
                className="rounded-lg p-1.5 text-textMuted hover:bg-surface3"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNav(false)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-surface1/95 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-textSecondary hover:bg-surface3 md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-medium text-textMuted">
              Operations Workspace · Role-Scoped Access
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 text-xs font-medium text-textSecondary hover:bg-surface3 hover:text-textPrimary"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-warning" /> : <Moon className="h-4 w-4" />}
              <span className="hidden sm:inline">{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>

            <Link
              to="/staff/notifications"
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

            <Link
              to="/staff/profile"
              className="hidden border-l border-border pl-3 text-right sm:block hover:opacity-90"
            >
              <p className="text-xs font-semibold text-textPrimary">
                {profile?.full_name || profile?.email}
              </p>
              <div className="mt-0.5 flex justify-end">
                <Badge tone={statusToTone(roleCode)}>{roleName || roleCode}</Badge>
              </div>
            </Link>

            <button
              type="button"
              onClick={signOut}
              aria-label="Sign out"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-surface2 px-2.5 text-xs font-medium text-textSecondary hover:border-danger/50 hover:text-danger"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden lg:inline">Sign out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1360px] flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
