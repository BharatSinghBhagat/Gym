import { format, parseISO } from "date-fns"
import { AlertTriangle, ArrowUpRight, CalendarClock, CreditCard, IndianRupee, Sparkles, UserCheck, UserPlus, Users, UserX } from "lucide-react"
import { motion } from "motion/react"
import { Link } from "react-router-dom"
import { EmptyState, PageHeader, Panel } from "@/components/app/common"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/lib/auth"
import { fmtDateShort } from "@/lib/dates"
import { inr } from "@/lib/format"
import { useDashboard, useGym } from "@/lib/queries"
import { cn } from "@/lib/utils"

export default function Dashboard() {
  const { me } = useAuth()
  const { data: gym } = useGym()
  const { data: s, isLoading } = useDashboard(7)
  const hour = new Date().getHours()
  const firstName = me?.user?.name?.split(" ")[0]

  const cards = s
    ? [
        { label: "Total members", value: s.totalMembers, icon: Users, to: "/owner/members", hint: `${s.invited} not signed in yet` },
        { label: "Active memberships", value: s.activeMemberships, icon: UserCheck, to: "/owner/members?ms=Active", hint: "Valid today" },
        { label: "Expiring soon", value: s.expiringSoon, icon: CalendarClock, to: "/owner/members?expiry=7d&sort=expiry", hint: `Next ${s.window} days`, tone: "warning" },
        { label: "Expired", value: s.expired, icon: UserX, to: "/owner/members?ms=Expired", hint: "Need renewal", tone: "danger" },
      ]
    : []
  const health = s ? [
    { k: "Active", n: s.activeMemberships, cls: "bg-success", to: "Active" },
    { k: "Upcoming", n: s.upcoming, cls: "bg-info", to: "Upcoming" },
    { k: "Expired", n: s.expired, cls: "bg-destructive", to: "Expired" },
  ] : []
  const healthTotal = health.reduce((a, b) => a + b.n, 0) || 1
  const planTotal = s?.planMix.reduce((a, b) => a + b.count, 0) || 1

  return (
    <>
      <PageHeader
        eyebrow={gym ? format(parseISO(gym.today), "EEEE, d MMMM") : " "}
        title={<>Good {hour < 12 ? "morning" : hour < 17 ? "afternoon" : "evening"}{firstName && <>, <span className="text-primary luxe:italic">{firstName}</span></>}</>}
        sub={gym ? `${gym.name} · here's what needs your attention today.` : " "}
        actions={<Button asChild className="h-10 font-semibold"><Link to="/owner/members?add=1"><UserPlus /> Add member</Link></Button>}
      />

      {s && s.totalMembers === 0 && (
        <div className="mb-5 flex flex-col items-start gap-3 rounded-2xl border border-primary/40 bg-primary/8 p-5 sm:flex-row sm:items-center luxe:rounded-sm">
          <Sparkles className="size-6 shrink-0 text-primary" />
          <div className="flex-1">
            <p className="font-semibold">Your gym is set up 🎉</p>
            <p className="text-sm text-muted-foreground">Add your first member with their mobile number. They can then sign in to see their membership.</p>
          </div>
          <Button asChild><Link to="/owner/members?add=1">Add first member</Link></Button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-6">
        {isLoading && Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
        {cards.map((c, i) => (
          <motion.div key={c.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}>
            <Link to={c.to} className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/50 luxe:rounded-sm">
              <div className="flex items-center justify-between">
                <span className={cn("grid size-9 place-items-center rounded-lg luxe:rounded-full", c.tone === "warning" ? "bg-warning/12 text-warning" : c.tone === "danger" ? "bg-destructive/12 text-destructive" : "bg-primary/12 text-primary")}>
                  <c.icon className="size-4.5" />
                </span>
                <ArrowUpRight className="size-4 opacity-0 transition-opacity group-hover:opacity-70" />
              </div>
              <div className="headline mt-4 text-3xl sm:text-4xl">{c.value}</div>
              <div className="mt-1 text-sm font-medium text-foreground/90">{c.label}</div>
              <div className="text-xs text-muted-foreground">{c.hint}</div>
            </Link>
          </motion.div>
        ))}
        {s && [
          { label: "Pending payments", value: s.revenue.pendingCount, icon: CreditCard, to: "/owner/payments?status=Pending", hint: s.revenue.pendingCount ? `${inr(s.revenue.pendingAmount)} to review` : "Nothing to review", tone: s.revenue.pendingCount ? "warning" : undefined },
          { label: "Collected this month", value: inr(s.revenue.thisMonth), icon: IndianRupee, to: "/owner/payments?status=Approved&range=month&sort=-date", hint: `Today ${inr(s.revenue.today)} · last month ${inr(s.revenue.lastMonth)}` },
        ].map((c, i) => (
          <motion.div key={c.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: (i + 4) * 0.05 }}>
            <Link to={c.to} className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-primary/50 luxe:rounded-sm">
              <div className="flex items-center justify-between">
                <span className={cn("grid size-9 place-items-center rounded-lg luxe:rounded-full", c.tone === "warning" ? "bg-warning/12 text-warning" : "bg-primary/12 text-primary")}><c.icon className="size-4.5" /></span>
                <ArrowUpRight className="size-4 opacity-0 transition-opacity group-hover:opacity-70" />
              </div>
              <div className="headline mt-4 text-3xl tabular-nums sm:text-4xl">{c.value}</div>
              <div className="mt-1 text-sm font-medium text-foreground/90">{c.label}</div>
              <div className="text-xs text-muted-foreground">{c.hint}</div>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Panel title="Membership health" sub="Current membership per member">
          {!s ? <Skeleton className="m-5 h-40" /> : (
            <div className="p-5">
              <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted">
                {health.map((h) => <div key={h.k} className={h.cls} style={{ width: `${(h.n / healthTotal) * 100}%` }} title={`${h.k}: ${h.n}`} />)}
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2">
                {health.map((h) => (
                  <Link key={h.k} to={`/owner/members?ms=${h.to}`} className="rounded-lg p-2 hover:bg-muted/50">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className={cn("size-2 rounded-full", h.cls)} />{h.k}</div>
                    <div className="headline mt-1 text-2xl">{h.n}</div>
                  </Link>
                ))}
              </div>
              <div className="mt-5 border-t border-border pt-4">
                <p className="mb-3 text-xs font-medium tracking-wider text-muted-foreground uppercase">Active by plan</p>
                {s.planMix.length === 0 ? <p className="text-sm text-muted-foreground">No active memberships yet.</p> : (
                  <div className="space-y-3">
                    {s.planMix.map((p) => {
                      const pct = Math.round((p.count / planTotal) * 100)
                      return (
                        <div key={p.name}>
                          <div className="mb-1 flex justify-between text-sm"><span>{p.name}</span><span className="text-muted-foreground">{p.count} · {pct}%</span></div>
                          <div className="h-2 rounded-full bg-muted"><motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9 }} className="h-full rounded-full bg-primary" /></div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Expiring this week" sub="Renew before they lapse" action={<Link to="/owner/members?expiry=7d&sort=expiry" className="text-xs font-medium text-primary hover:underline">Expiry tracker</Link>}>
          {!s ? <Skeleton className="m-5 h-40" /> : s.expiringList.length === 0 ? (
            <EmptyState icon={AlertTriangle} title="Nothing expiring" text={`No memberships end in the next ${s.window} days.`} />
          ) : (
            <ul className="divide-y divide-border">
              {s.expiringList.map((ms) => {
                const left = Math.round((Date.parse(ms.endDate) - Date.parse(s.today)) / 86400000)
                return (
                  <li key={ms.id} className="flex items-center gap-3 px-5 py-3">
                    <div className={cn("grid size-11 shrink-0 place-items-center rounded-xl text-center leading-none luxe:rounded-full", left <= 1 ? "bg-destructive/15 text-destructive" : "bg-warning/12 text-warning")}>
                      <span className="headline text-lg">{left}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{ms.memberName}</p>
                      <p className="text-xs text-muted-foreground">{ms.planName} · ends {fmtDateShort(ms.endDate)} · {left === 0 ? "today" : `${left} day${left > 1 ? "s" : ""} left`}</p>
                    </div>
                    <Button asChild size="sm" variant="outline"><Link to={`/owner/members?renew=${ms.memberId}`}>Renew</Link></Button>
                  </li>
                )
              })}
            </ul>
          )}
        </Panel>
      </div>
    </>
  )
}
