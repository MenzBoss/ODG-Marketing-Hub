import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { RoleGuard } from './components/common/RoleGuard';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { UsersPage } from './pages/admin/UsersPage';
import { SettingsPage } from './pages/admin/SettingsPage';
import { AuditLogsPage } from './pages/admin/AuditLogsPage';
import { TrashLeadsPage } from './pages/admin/TrashLeadsPage';
import { ProfilePage } from './pages/profile/ProfilePage';
import { DashboardHubPage } from './pages/dashboard/DashboardHubPage';
import { ChannelsPage } from './pages/channels/ChannelsPage';
import { CampaignsPage } from './pages/campaigns/CampaignsPage';
import { LeadsPage } from './pages/leads/LeadsPage';
import { LeadDetailPage } from './pages/leads/LeadDetailPage';
import { FollowUpsPage } from './pages/activities/FollowUpsPage';
import { PlannerPage } from './pages/planner/PlannerPage';
import { TargetsPage } from './pages/targets/TargetsPage';
import { ReportsHubPage } from './pages/reports/ReportsHubPage';
import { SmsPage } from './pages/sms/SmsPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                {/* Public Auth Routes */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/reset-password" element={<ResetPasswordPage />} />

                {/* Protected Application Shell */}
                <Route
                  element={
                    <RoleGuard>
                      <AppShell />
                    </RoleGuard>
                  }
                >
                  <Route index element={<DashboardHubPage />} />
                  <Route path="/profile" element={<ProfilePage />} />

                  {/* Core, KPI & Report Modules */}
                  <Route path="/channels" element={<ChannelsPage />} />
                  <Route path="/campaigns" element={<CampaignsPage />} />
                  <Route path="/leads" element={<LeadsPage />} />
                  <Route path="/leads/:id" element={<LeadDetailPage />} />
                  <Route path="/sms" element={<SmsPage />} />
                  <Route path="/follow-ups" element={<FollowUpsPage />} />
                  <Route path="/planner" element={<PlannerPage />} />
                  <Route path="/targets" element={<TargetsPage />} />
                  <Route path="/reports" element={<ReportsHubPage />} />

                  {/* Admin & System Modules */}
                  <Route
                    path="/admin/users"
                    element={
                      <RoleGuard allowedRoles={['admin', 'manager']}>
                        <UsersPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/admin/settings"
                    element={
                      <RoleGuard allowedRoles={['admin', 'manager']}>
                        <SettingsPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/admin/audit-logs"
                    element={
                      <RoleGuard allowedRoles={['admin']}>
                        <AuditLogsPage />
                      </RoleGuard>
                    }
                  />
                  <Route
                    path="/admin/trash"
                    element={
                      <RoleGuard allowedRoles={['admin']}>
                        <TrashLeadsPage />
                      </RoleGuard>
                    }
                  />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
};

export default App;
