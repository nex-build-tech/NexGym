import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "@/context/auth-context";
import { ThemeProvider } from "@/context/theme-context";
import { AppShell } from "@/components/layout/app-shell";
import { LoginPage } from "@/pages/login-page";
import { DashboardPage } from "@/pages/dashboard-page";
import { MembersPage } from "@/pages/members-page";
import { MemberProfilePage } from "@/pages/member-profile-page";
import { MembersImportPage } from "@/pages/members-import-page";
import { PlansPage } from "@/pages/plans-page";
import { ReceiptsPage } from "@/pages/receipts-page";
import { CalendarPage } from "@/pages/calendar-page";
import { LeadsPage } from "@/pages/leads-page";
import { ExpensesPage } from "@/pages/expenses-page";
import { PtPage } from "@/pages/pt-page";
import { SettingsPage } from "@/pages/settings-page";
import { AdminPage } from "@/pages/admin-page";

function ProtectedRoutes() {
  const { session, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
        Loading NexGym...
      </div>
    );
  }
  if (!session) return <Navigate to="/login" replace />;
  return <AppShell />;
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<ProtectedRoutes />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route path="/members/import" element={<MembersImportPage />} />
            <Route path="/members/:id" element={<MemberProfilePage />} />
            <Route path="/plans" element={<PlansPage />} />
            <Route path="/receipts" element={<ReceiptsPage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/leads" element={<LeadsPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/pt" element={<PtPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<AdminPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
      <Toaster position="top-right" richColors closeButton />
    </AuthProvider>
    </ThemeProvider>
  );
}
