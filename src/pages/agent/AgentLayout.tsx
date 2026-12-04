import React from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Home, LogOut, MessageSquare, CalendarCheck, Building2, LayoutDashboard } from 'lucide-react';
import { supabaseService } from '../../services/supabaseService';
import { AgentInfo } from '../../types/property';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useAsync } from '../../hooks/useAsync';
import { ErrorBlock, LoadingBlock } from '../../components/common/AsyncState';

export interface AgentContext {
  agent: AgentInfo;
}

const NAV = [
  { to: '/agent', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/agent/inquiries', label: 'Inquiries', icon: MessageSquare },
  { to: '/agent/visits', label: 'Visits', icon: CalendarCheck },
  { to: '/agent/listings', label: 'Listings', icon: Building2 },
];

export const AgentLayout: React.FC = () => {
  const { user, signOut } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { data: agent, loading, error, reload } = useAsync(() => supabaseService.getMyAgent(), []);

  const handleSignOut = async () => {
    try {
      await signOut();
      navigate('/', { replace: true });
    } catch (e) {
      addToast(e instanceof Error ? e.message : 'Could not sign out.', 'error');
    }
  };

  return (
    <div className="min-h-screen bg-ivory-100">
      <header className="bg-forest text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <Link to="/agent" className="font-semibold tracking-tight">Korutla Properties <span className="text-gold font-normal">· Agent</span></Link>
          <div className="flex items-center gap-3 text-sm">
            <span className="hidden sm:inline text-white/80 truncate max-w-48">{agent?.name ?? user?.email}</span>
            <Link to="/" className="p-2 rounded-md hover:bg-white/10" title="View website" aria-label="View website"><Home className="w-4 h-4" /></Link>
            <button onClick={handleSignOut} className="p-2 rounded-md hover:bg-white/10 cursor-pointer" title="Sign out" aria-label="Sign out"><LogOut className="w-4 h-4" /></button>
          </div>
        </div>
        <nav className="max-w-6xl mx-auto px-4 sm:px-6 flex gap-1 overflow-x-auto" aria-label="Agent navigation">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2 px-4 py-2.5 text-sm whitespace-nowrap border-b-2 ${isActive ? 'border-gold text-white font-semibold' : 'border-transparent text-white/70 hover:text-white'}`
              }
            >
              <Icon className="w-4 h-4" /> {label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <LoadingBlock />
        ) : error ? (
          <ErrorBlock message={error} onRetry={reload} />
        ) : !agent ? (
          <div className="max-w-lg mx-auto bg-white border border-neutral-200 rounded-2xl p-8 text-center">
            <h1 className="text-lg font-bold mb-2">Your agent profile isn't linked yet</h1>
            <p className="text-sm text-charcoal/70">
              The administrator must add you under Agents using the email {user?.email ? <b>{user.email}</b> : 'you sign in with'}. Then sign out and sign in again.
            </p>
          </div>
        ) : (
          <Outlet context={{ agent } satisfies AgentContext} />
        )}
      </main>
    </div>
  );
};

export default AgentLayout;
