import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import Layout from './components/layout/Layout';
import { AuthProvider } from './context/AuthContext';
import { FavoritesProvider } from './context/FavoritesContext';
import { ToastProvider } from './context/ToastContext';
import ConfigGate from './components/auth/ConfigGate';
import RequireAuth from './components/auth/RequireAuth';
import RequireAgent from './components/auth/RequireAgent';
import RequireAdmin from './components/auth/RequireAdmin';

// Public pages
const HomePage = lazy(() => import('./pages/HomePage'));
const BuyPage = lazy(() => import('./pages/BuyPage'));
const RentPage = lazy(() => import('./pages/RentPage'));
const ApartmentsPage = lazy(() => import('./pages/ApartmentsPage'));
const PlotsPage = lazy(() => import('./pages/PlotsPage'));
const CommercialPage = lazy(() => import('./pages/CommercialPage'));
const FarmLandPage = lazy(() => import('./pages/FarmLandPage'));
const PropertyDetailPage = lazy(() => import('./pages/PropertyDetailPage'));
const SellPage = lazy(() => import('./pages/SellPage'));
const SavedPage = lazy(() => import('./pages/SavedPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const MapSearchPage = lazy(() => import('./pages/MapSearchPage'));
const AgentProfilePage = lazy(() => import('./pages/AgentProfilePage'));
const ScheduleVisitPage = lazy(() => import('./pages/ScheduleVisitPage'));
const LocationsPage = lazy(() => import('./pages/LocationsPage'));
const CityPage = lazy(() => import('./pages/CityPage'));
const SignInPage = lazy(() => import('./pages/auth/SignInPage'));
const AgentRegisterPage = lazy(() => import('./pages/auth/AgentRegisterPage'));

// User dashboard
const DashboardLayout = lazy(() => import('./pages/dashboard/DashboardLayout'));
const DashboardOverview = lazy(() => import('./pages/dashboard/DashboardOverview'));
const DashboardProperties = lazy(() => import('./pages/dashboard/DashboardProperties'));
const DashboardSaved = lazy(() => import('./pages/dashboard/DashboardSaved'));
const DashboardInquiries = lazy(() => import('./pages/dashboard/DashboardInquiries'));
const DashboardVisits = lazy(() => import('./pages/dashboard/DashboardVisits'));
const DashboardMessages = lazy(() => import('./pages/dashboard/DashboardMessages'));
const DashboardProfile = lazy(() => import('./pages/dashboard/DashboardProfile'));
const DashboardSettings = lazy(() => import('./pages/dashboard/DashboardSettings'));

// Admin application
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminLayout = lazy(() => import('./pages/admin/AdminLayout'));
const AdminOverview = lazy(() => import('./pages/admin/AdminOverview'));
const AdminProperties = lazy(() => import('./pages/admin/AdminProperties'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'));
const AdminAgents = lazy(() => import('./pages/admin/AdminAgents'));
const AdminInquiries = lazy(() => import('./pages/admin/AdminInquiries'));
const AdminVisits = lazy(() => import('./pages/admin/AdminVisits'));
const AdminAreas = lazy(() => import('./pages/admin/AdminAreas'));
const AdminReviews = lazy(() => import('./pages/admin/AdminReviews'));
const AdminNotifications = lazy(() => import('./pages/admin/AdminNotifications'));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'));
const AgentLayout = lazy(() => import('./pages/agent/AgentLayout'));
const AgentOverview = lazy(() => import('./pages/agent/AgentOverview'));
const AgentInquiries = lazy(() => import('./pages/agent/AgentInquiries'));
const AgentVisits = lazy(() => import('./pages/agent/AgentVisits'));
const AgentListings = lazy(() => import('./pages/agent/AgentListings'));

const PageLoader = () => (
  <div className="min-h-[70vh] flex items-center justify-center" role="status" aria-label="Loading">
    <div className="w-10 h-10 border-4 border-forest/20 border-t-forest rounded-full animate-spin" />
  </div>
);

/** Public website shell (navbar + footer). The admin app does not use it. */
const PublicShell: React.FC = () => (
  <Layout>
    <Suspense fallback={<PageLoader />}>
      <Outlet />
    </Suspense>
  </Layout>
);

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <ConfigGate>
            <FavoritesProvider>
              <Routes>
                {/* ───────── Public website ───────── */}
                <Route element={<PublicShell />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/buy" element={<BuyPage />} />
                  <Route path="/rent" element={<RentPage />} />
                  <Route path="/apartments" element={<ApartmentsPage />} />
                  <Route path="/plots" element={<PlotsPage />} />
                  <Route path="/commercial" element={<CommercialPage />} />
                  <Route path="/farm-land" element={<FarmLandPage />} />
                  <Route
                    path="/sell"
                    element={
                      <RequireAuth>
                        <SellPage />
                      </RequireAuth>
                    }
                  />
                  <Route path="/saved" element={<SavedPage />} />
                  <Route path="/compare" element={<ComparePage />} />
                  <Route path="/map" element={<MapSearchPage />} />
                  <Route path="/agent/:id" element={<AgentProfilePage />} />
                  <Route path="/locations" element={<LocationsPage />} />
                  <Route path="/locations/:city" element={<CityPage />} />

                  {/* Full property details + visit booking require a verified session */}
                  <Route
                    path="/property/:id"
                    element={
                      <RequireAuth>
                        <PropertyDetailPage />
                      </RequireAuth>
                    }
                  />
                  <Route
                    path="/schedule-visit/:propertyId"
                    element={
                      <RequireAuth>
                        <ScheduleVisitPage />
                      </RequireAuth>
                    }
                  />

                  {/* Passwordless OTP sign-in (sign-up happens automatically on first verification) */}
                  <Route path="/signin" element={<SignInPage />} />
                  <Route path="/agent/register" element={<AgentRegisterPage />} />
                  <Route path="/signup" element={<Navigate to="/signin" replace />} />
                  <Route path="/forgot-password" element={<Navigate to="/signin" replace />} />

                  {/* User dashboard */}
                  <Route
                    path="/dashboard"
                    element={
                      <RequireAuth>
                        <DashboardLayout />
                      </RequireAuth>
                    }
                  >
                    <Route index element={<DashboardOverview />} />
                    <Route path="properties" element={<DashboardProperties />} />
                    <Route path="saved" element={<DashboardSaved />} />
                    <Route path="inquiries" element={<DashboardInquiries />} />
                    <Route path="visits" element={<DashboardVisits />} />
                    <Route path="messages" element={<DashboardMessages />} />
                    <Route path="profile" element={<DashboardProfile />} />
                    <Route path="settings" element={<DashboardSettings />} />
                  </Route>
                </Route>

                {/* ───────── Admin application (separate shell, database-verified role) ───────── */}
                <Route
                  path="/admin/login"
                  element={
                    <Suspense fallback={<PageLoader />}>
                      <AdminLoginPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <RequireAdmin>
                      <Suspense fallback={<PageLoader />}>
                        <AdminLayout />
                      </Suspense>
                    </RequireAdmin>
                  }
                >
                  <Route index element={<AdminOverview />} />
                  <Route path="properties" element={<AdminProperties />} />
                  <Route path="users" element={<AdminUsers />} />
                  <Route path="agents" element={<AdminAgents />} />
                  <Route path="inquiries" element={<AdminInquiries />} />
                  <Route path="visits" element={<AdminVisits />} />
                  <Route path="locations" element={<AdminAreas />} />
                  <Route path="areas" element={<Navigate to="/admin/locations" replace />} />
                  <Route path="reviews" element={<AdminReviews />} />
                  <Route path="notifications" element={<AdminNotifications />} />
                  <Route path="settings" element={<AdminSettings />} />
                </Route>

                {/* ───────── Agent portal (agent accounts only; data limited by RLS) ───────── */}
                <Route
                  path="/agent"
                  element={
                    <RequireAgent>
                      <Suspense fallback={<PageLoader />}>
                        <AgentLayout />
                      </Suspense>
                    </RequireAgent>
                  }
                >
                  <Route index element={<AgentOverview />} />
                  <Route path="inquiries" element={<AgentInquiries />} />
                  <Route path="visits" element={<AgentVisits />} />
                  <Route path="listings" element={<AgentListings />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </FavoritesProvider>
          </ConfigGate>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
