import React, { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building,
  Calendar,
  ChevronDown,
  ExternalLink,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Star,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { supabaseService } from '../../services/supabaseService';

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/properties', label: 'Properties', icon: Building },
  { to: '/admin/users', label: 'Users', icon: Users },
  { to: '/admin/agents', label: 'Agents', icon: UserCog },
  { to: '/admin/inquiries', label: 'Inquiries', icon: MessageSquare },
  { to: '/admin/visits', label: 'Site Visits', icon: Calendar },
  { to: '/admin/locations', label: 'Locations', icon: MapPin },
  { to: '/admin/reviews', label: 'Reviews', icon: Star },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
];

const TITLES: Record<string, string> = Object.fromEntries(NAV.map((n) => [n.to, n.label]));

export const AdminLayout: React.FC = () => {
  const { user, signOut } = useAuth();
  const { addToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const [drawer, setDrawer] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [query, setQuery] = useState('');

  const loadUnread = useCallback(async () => {
    try {
      const list = await supabaseService.getNotifications();
      setUnread(list.filter((n) => !n.isRead).length);
    } catch (e) {
      console.warn('Could not refresh notification count', e);
    }
  }, []);

  useEffect(() => {
    void loadUnread();
    const t = setInterval(loadUnread, 30000);
    return () => clearInterval(t);
  }, [loadUnread, location.pathname]);

  useEffect(() => {
    setDrawer(false);
    setMenuOpen(false);
  }, [location.pathname]);

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/admin/login', { replace: true });
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not sign out.', 'error');
    }
  };

  const pageTitle = TITLES[location.pathname] ?? 'Admin';
  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q) navigate(`/admin/properties?q=${encodeURIComponent(q)}`);
  };

  const sidebar = (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Admin navigation">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition ${
              isActive ? 'bg-forest text-white shadow-sm' : 'text-charcoal/75 hover:bg-forest/5 hover:text-forest'
            }`
          }
        >
          <Icon className="w-4 h-4 shrink-0" />
          <span className="flex-1">{label}</span>
          {to === '/admin/notifications' && unread > 0 && (
            <span className="min-w-5 h-5 px-1 rounded-full bg-gold text-white text-[10px] font-bold flex items-center justify-center">
              {unread > 99 ? '99+' : unread}
            </span>
          )}
        </NavLink>
      ))}
    </nav>
  );

  const brand = (
    <div className="h-14 px-4 flex items-center gap-2.5 border-b border-neutral-200 shrink-0">
      <div className="w-8 h-8 rounded-lg bg-forest text-gold flex items-center justify-center">
        <ShieldCheck className="w-5 h-5" />
      </div>
      <div className="leading-tight">
        <div className="text-sm font-bold text-forest">Korutla Properties</div>
        <div className="text-[10px] uppercase tracking-wider text-mutedGray">Admin</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-50 text-charcoal">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col bg-white border-r border-neutral-200 z-30">
        {brand}
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {drawer && (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="absolute inset-0 bg-black/40" onClick={() => setDrawer(false)} aria-hidden />
          <aside className="relative w-64 max-w-[80%] bg-white flex flex-col shadow-xl">
            <button
              onClick={() => setDrawer(false)}
              aria-label="Close menu"
              className="absolute top-3 right-3 p-1.5 rounded-md hover:bg-neutral-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            {brand}
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        {/* Top bar */}
        <header className="sticky top-0 z-20 h-14 bg-white/90 backdrop-blur border-b border-neutral-200 flex items-center gap-3 px-4 sm:px-6">
          <button
            onClick={() => setDrawer(true)}
            aria-label="Open menu"
            className="lg:hidden p-2 -ml-2 rounded-md hover:bg-neutral-100 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-sm text-mutedGray min-w-0">
            <Link to="/admin" className="hover:text-forest">
              Admin
            </Link>
            {location.pathname !== '/admin' && (
              <>
                <span>/</span>
                <span className="text-charcoal font-medium truncate">{pageTitle}</span>
              </>
            )}
          </nav>
          <span className="sm:hidden text-sm font-semibold truncate">{pageTitle}</span>

          <form onSubmit={onSearch} className="ml-auto hidden md:block" role="search">
            <div className="relative">
              <Search className="w-4 h-4 text-mutedGray absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search properties…"
                aria-label="Search properties"
                className="w-64 pl-9 pr-3 py-1.5 text-sm rounded-lg border border-neutral-200 bg-neutral-50 focus:bg-white focus:outline-none focus:border-forest focus:ring-2 focus:ring-forest/10"
              />
            </div>
          </form>

          <Link
            to="/admin/notifications"
            aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
            className="relative ml-auto md:ml-0 p-2 rounded-lg hover:bg-neutral-100"
          >
            <Bell className="w-5 h-5" />
            {unread > 0 && (
              <span className="absolute top-0.5 right-0.5 min-w-4 h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </Link>

          <div className="relative">
            <button
              onClick={() => setMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-full hover:bg-neutral-100 cursor-pointer"
            >
              <img src={user?.photo} alt="" className="w-7 h-7 rounded-full object-cover border border-gold" />
              <span className="hidden sm:block text-sm font-medium max-w-32 truncate">{user?.name}</span>
              <ChevronDown className="w-3.5 h-3.5 text-mutedGray" />
            </button>
            {menuOpen && (
              <div role="menu" className="absolute right-0 mt-2 w-56 bg-white border border-neutral-200 rounded-xl shadow-lg py-1.5 z-30">
                <div className="px-3 py-2 border-b border-neutral-100">
                  <div className="text-sm font-semibold truncate">{user?.name}</div>
                  <div className="text-xs text-mutedGray truncate">{user?.email || user?.phone}</div>
                </div>
                <Link to="/" role="menuitem" className="flex items-center gap-2 px-3 py-2 text-sm hover:bg-neutral-50">
                  <ExternalLink className="w-4 h-4" /> View website
                </Link>
                <button
                  role="menuitem"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="px-4 sm:px-6 py-6 max-w-[1400px]">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
