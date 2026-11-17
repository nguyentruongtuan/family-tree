import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom"

import { RequireAuth } from "@/components/AppLayout"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AuthProvider } from "@/lib/auth"
import { AuthPage } from "@/pages/AuthPage"
import { DashboardPage } from "@/pages/DashboardPage"
import { InvitePage } from "@/pages/InvitePage"
import { ProfilePage } from "@/pages/ProfilePage"
import { PublicTreePage } from "@/pages/PublicTreePage"
import { SettingsPage } from "@/pages/SettingsPage"
import { TreePage } from "@/pages/TreePage"

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: (count, err) => count < 2 && !("status" in err && (err.status as number) < 500) } },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/signup" element={<AuthPage mode="signup" />} />
              <Route path="/p/:slug" element={<PublicTreePage />} />
              <Route path="/users/:userId" element={<ProfilePage />} />
              <Route element={<RequireAuth />}>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/trees/:treeId" element={<TreePage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="/invite/:token" element={<InvitePage />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
          <Toaster position="bottom-right" />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}
