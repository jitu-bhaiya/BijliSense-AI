import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { AuthProvider, useAuth } from './contexts/AuthContext.tsx';
import { LanguageProvider } from './contexts/LanguageContext.tsx';
import { ThemeProvider } from './contexts/ThemeContext.tsx';
import AppLayout from './layouts/AppLayout.tsx';
import AdminLayout from './layouts/AdminLayout.tsx';
import LandingPage from './pages/LandingPage.tsx';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
} from './pages/AuthPages.tsx';
import DashboardPage from './pages/DashboardPage.tsx';
import AdminDashboardPage from './pages/AdminDashboardPage.tsx';
import BillAnalyzerPage from './pages/BillAnalyzerPage.tsx';
import AssistantPage from './pages/AssistantPage.tsx';
import RecommendationsPage from './pages/RecommendationsPage.tsx';
import SolarGuidancePage from './pages/SolarGuidancePage.tsx';
import ReportsHistoryPage from './pages/ReportsHistoryPage.tsx';
import ProfilePage from './pages/ProfilePage.tsx';
import SmartToolsPage from './pages/SmartToolsPage.tsx';
import FetchBillPage from './pages/FetchBillPage.tsx';
import EnergyMapPage from './pages/EnergyMapPage.tsx';
import GovHelpHubPage from './pages/GovHelpHubPage.tsx';
import BenefitFinderPage from './pages/BenefitFinderPage.tsx';
import SolarSubsidyCalculatorPage from './pages/SolarSubsidyCalculatorPage.tsx';
import ComplaintAssistantPage from './pages/ComplaintAssistantPage.tsx';

function UserRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }
  if (user?.role === 'admin') {
    return <Navigate to="/admin" replace />;
  }
  return <>{children}</>;
}

function AdminRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) {
    return <Navigate to="/auth/login" replace />;
  }
  if (user?.role !== 'admin') {
    return <Navigate to="/app/dashboard" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LanguageProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth/login" element={<LoginPage />} />
                <Route path="/auth/register" element={<RegisterPage />} />
                <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/auth/reset-password" element={<ResetPasswordPage />} />

                {/* Dedicated Admin Dashboard */}
                <Route
                  path="/admin"
                  element={
                    <AdminRoute>
                      <AdminLayout />
                    </AdminRoute>
                  }
                >
                  <Route index element={<AdminDashboardPage section="overview" />} />
                  <Route path="households" element={<AdminDashboardPage section="households" />} />
                  <Route path="activity" element={<AdminDashboardPage section="activity" />} />
                </Route>

                {/* Dedicated Household User Dashboard */}
                <Route
                  path="/app"
                  element={
                    <UserRoute>
                      <AppLayout />
                    </UserRoute>
                  }
                >
                  <Route index element={<Navigate to="/app/dashboard" replace />} />
                  <Route path="dashboard" element={<DashboardPage />} />
                  <Route path="fetch-bill" element={<FetchBillPage />} />
                  <Route path="analyzer" element={<BillAnalyzerPage />} />
                  <Route path="tools" element={<SmartToolsPage />} />
                  <Route path="assistant" element={<AssistantPage />} />
                  <Route path="energy-map" element={<EnergyMapPage />} />
                  <Route path="recommendations" element={<RecommendationsPage />} />
                  <Route path="solar" element={<SolarGuidancePage />} />
                  <Route path="gov-help" element={<GovHelpHubPage />} />
                  <Route path="gov-help/benefits" element={<BenefitFinderPage />} />
                  <Route path="gov-help/solar-subsidy" element={<SolarSubsidyCalculatorPage />} />
                  <Route path="gov-help/complaints" element={<ComplaintAssistantPage />} />
                  <Route path="reports" element={<ReportsHistoryPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </LanguageProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
