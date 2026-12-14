import { lazy, Suspense, useEffect } from "react"
import { Navigate, Route, Routes, useLocation } from "react-router-dom"
import { OwnerShell } from "@/components/app/OwnerShell"
import { RequireRole } from "@/components/app/RequireRole"
import Landing from "@/pages/Landing"

const Login = lazy(() => import("@/pages/Login"))
const Onboarding = lazy(() => import("@/pages/Onboarding"))
const Join = lazy(() => import("@/pages/Join"))
const Dashboard = lazy(() => import("@/pages/owner/Dashboard"))
const Members = lazy(() => import("@/pages/owner/Members"))
const Payments = lazy(() => import("@/pages/owner/Payments"))
const Plans = lazy(() => import("@/pages/owner/Plans"))
const Settings = lazy(() => import("@/pages/owner/Settings"))
const MemberPortal = lazy(() => import("@/pages/member/MemberPortal"))

function ScrollTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export default function App() {
  return (
    <>
      <ScrollTop />
      <Suspense fallback={<div className="grid min-h-svh place-items-center"><div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/join" element={<Join />} />
          <Route path="/owner" element={<RequireRole role="owner"><OwnerShell /></RequireRole>}>
            <Route index element={<Dashboard />} />
            <Route path="members" element={<Members />} />
            <Route path="payments" element={<Payments />} />
            <Route path="plans" element={<Plans />} />
            {/* WhatsApp page hidden until the feature is built; old links go to the dashboard */}
            <Route path="notifications" element={<Navigate to="/owner" replace />} />
            <Route path="settings" element={<Settings />} />
          </Route>
          <Route path="/member" element={<RequireRole role="member"><MemberPortal /></RequireRole>} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </Suspense>
    </>
  )
}
