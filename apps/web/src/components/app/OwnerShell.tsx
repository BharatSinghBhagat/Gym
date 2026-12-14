import { CalendarClock, CreditCard, LayoutDashboard, LogOut, MoreHorizontal, Settings, Tags, Users } from "lucide-react"
import { motion } from "motion/react"
import { useState } from "react"
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom"
import { Logo } from "@/components/shared/Logo"
import { ThemeToggle } from "@/components/shared/ThemeToggle"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useAuth } from "@/lib/auth"
import { initials } from "@/lib/format"
import { useGym } from "@/lib/queries"
import { cn } from "@/lib/utils"

type NavEntry = { to: string; label: string; icon: typeof Users; end?: boolean; badge?: "preview" }
const NAV: NavEntry[] = [
  { to: "/owner", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/owner/members", label: "Members", icon: Users },
  { to: "/owner/payments", label: "Payments", icon: CreditCard },
  { to: "/owner/members?expiry=7d&sort=expiry", label: "Expiry tracker", icon: CalendarClock },
  { to: "/owner/plans", label: "Plans", icon: Tags },
  // WhatsApp reminders: on hold until after the one-month trial (page kept in pages/owner/Notifications.tsx).
  { to: "/owner/settings", label: "Settings", icon: Settings },
]
// Bottom tab bar on phones: the 4 most-used screens + "More"
const TABS = [NAV[0], NAV[1], NAV[2], NAV[4]]


function NavItem({ item, onClick }: { item: (typeof NAV)[number]; onClick?: () => void }) {
  const loc = useLocation()
  const [path, q] = item.to.split("?")
  const active = q ? loc.pathname === path && loc.search.includes(q.split("&")[0]) : item.end ? loc.pathname === path : loc.pathname.startsWith(path) && !(loc.search.includes("expiry=7d") && path === "/owner/members")
  return (
    <Link
      to={item.to}
      onClick={onClick}
      className={cn(
        "group relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors luxe:rounded-sm",
        active ? "text-primary-foreground" : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground",
      )}
    >
      {active && <motion.span layoutId="side-active" className="absolute inset-0 rounded-lg bg-primary luxe:rounded-sm" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
      <item.icon className="relative size-4.5" />
      <span className="relative">{item.label}</span>
      {item.badge && (
        <span className={cn("relative ml-auto rounded px-1.5 text-[0.6rem] font-semibold tracking-wide uppercase", active ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground")}>Preview</span>
      )}
    </Link>
  )
}

export function OwnerShell() {
  const [more, setMore] = useState(false)
  const loc = useLocation()
  const nav = useNavigate()
  const { me, signOut } = useAuth()
  const { data: gym } = useGym()
  const ownerName = me?.user?.name ?? me?.user?.phone ?? "Owner"

  return (
    <div className="flex min-h-svh">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar p-4 lg:flex">
        <Link to="/" className="px-2 pt-1 pb-6"><Logo /></Link>
        <nav className="flex flex-1 flex-col gap-1">
          {NAV.map((n) => <NavItem key={n.label} item={n} />)}
        </nav>
        <div className="rounded-xl border border-sidebar-border bg-sidebar-accent/50 p-3 luxe:rounded-sm">
          <p className="text-xs text-muted-foreground">Theme</p>
          <ThemeToggle showLabels className="mt-2 w-full [&_button]:px-1.5 [&_button]:text-[0.7rem]" />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-xl sm:px-6">
          <Link to="/" className="lg:hidden"><Logo compact /></Link>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{gym?.name ?? " "}</p>
            <p className="truncate text-xs text-muted-foreground">Owner workspace · {gym?.timezone ?? "…"} · {gym?.currency ?? "INR"}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle className="hidden sm:flex" />
            <DropdownMenu>
              <DropdownMenuTrigger className="rounded-full focus-visible:ring-2 focus-visible:ring-ring" aria-label="Account menu">
                <Avatar className="size-9 ring-2 ring-primary/40"><AvatarFallback className="bg-primary/15 font-semibold text-primary">{initials(ownerName)}</AvatarFallback></Avatar>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel>{ownerName}<p className="text-xs font-normal text-muted-foreground">Gym owner · {me?.user?.phone ?? me?.user?.email}</p></DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild><Link to="/owner/settings">Gym settings</Link></DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={async () => { await signOut(); nav("/login?role=owner") }}><LogOut /> Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="flex-1 px-4 pt-6 pb-28 sm:px-6 lg:pb-10">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <Outlet />
          </motion.div>
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Primary">
        {TABS.map((t) => (
          <NavLink key={t.label} to={t.to} end={t.end} className={({ isActive }) => cn("relative flex h-16 flex-col items-center justify-center gap-1 text-[0.68rem] font-medium", isActive ? "text-primary" : "text-muted-foreground")}>
            {({ isActive }) => (
              <>
                {isActive && <motion.span layoutId="tab-active" className="absolute top-0 h-0.5 w-10 rounded-full bg-primary" />}
                <span className="relative">
                  <t.icon className="size-5" />
                </span>
                {t.label}
              </>
            )}
          </NavLink>
        ))}
        <button onClick={() => setMore(true)} className="flex h-16 flex-col items-center justify-center gap-1 text-[0.68rem] font-medium text-muted-foreground">
          <MoreHorizontal className="size-5" /> More
        </button>
      </nav>
      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom" className="rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetHeader><SheetTitle>More</SheetTitle></SheetHeader>
          <div className="grid gap-1 px-4">
            {NAV.filter((n) => !TABS.includes(n)).map((n) => <NavItem key={n.label} item={n} onClick={() => setMore(false)} />)}
            <div className="mt-3 flex items-center justify-between border-t border-border pt-4">
              <span className="text-sm text-muted-foreground">Theme</span>
              <ThemeToggle showLabels />
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
