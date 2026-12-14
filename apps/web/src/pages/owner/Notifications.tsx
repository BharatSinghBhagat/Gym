import { CheckCheck, RefreshCw, Send, TriangleAlert } from "lucide-react"
import { useMemo, useState } from "react"
import { toast } from "sonner"
import { PageHeader, PreviewBanner, Panel } from "@/components/app/common"
import { StatusBadge } from "@/components/app/StatusBadge"
import { WhatsAppIcon } from "@/components/shared/SocialIcons"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { brand } from "@/config/brand"
import { EVENT_META } from "@/data/seed"
import type { MessageStatus, NotificationEvent } from "@/data/types"
import { fmtDateTime } from "@/lib/dates"
import { maskPhone } from "@/lib/format"
import { useStore } from "@/lib/store"

const fill = (t: string) =>
  t.replace("{{name}}", "Rohan").replace("{{gym}}", brand.fullName).replace(/{{plan}}/g, "Quarterly").replace(/{{end_date}}/g, "28 Nov 2026")
    .replace("{{amount}}", "₹2,500").replace("{{method}}", "UPI · GPay").replace("{{reason}}", "Amount does not match plan fee").replace("{{link}}", "forge.club/m")

export default function Notifications() {
  const { logs, prefs, members, togglePref, retryLog } = useStore()
  const [status, setStatus] = useState<MessageStatus | "all">("all")
  const [preview, setPreview] = useState<NotificationEvent>("expiry_7d")
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members])
  const shown = logs.filter((l) => status === "all" || l.status === status).slice(0, 60)
  const month = new Date().toISOString().slice(0, 7)
  const thisMonth = logs.filter((l) => l.sentAt.startsWith(month))
  const failed = logs.filter((l) => l.status === "Failed").length
  const optedIn = members.filter((m) => m.whatsappOptIn).length

  return (
    <>
      <PageHeader title="WhatsApp reminders" sub="Official WhatsApp Business Cloud API · approved templates only · opt-in members only" />
      <PreviewBanner milestone="M3">Sample data. The real WhatsApp Business integration (templates, scheduled reminders, delivery logs) arrives in Milestone 3.</PreviewBanner>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { k: "Messages this month", v: thisMonth.length, icon: Send },
          { k: "Delivered / read", v: `${Math.round((logs.filter((l) => ["Delivered", "Read"].includes(l.status)).length / Math.max(1, logs.length)) * 100)}%`, icon: CheckCheck },
          { k: "Failed", v: failed, icon: TriangleAlert },
          { k: "Opted-in members", v: `${optedIn}/${members.length}`, icon: WhatsAppIcon },
        ].map((s) => (
          <div key={s.k} className="rounded-2xl border border-border bg-card p-4 luxe:rounded-sm">
            <s.icon className="size-5 text-primary" />
            <p className="headline mt-3 text-3xl">{s.v}</p>
            <p className="text-xs text-muted-foreground">{s.k}</p>
          </div>
        ))}
      </div>

      <Tabs defaultValue="logs">
        <TabsList className="mb-4">
          <TabsTrigger value="logs">Delivery log</TabsTrigger>
          <TabsTrigger value="triggers">Triggers & templates</TabsTrigger>
        </TabsList>

        <TabsContent value="logs">
          <Panel title="Recent messages" sub="Retries reuse the same idempotency key — members never get duplicates"
            action={<Select value={status} onValueChange={(v) => setStatus(v as MessageStatus | "all")}><SelectTrigger size="sm" className="w-32" aria-label="Filter by status"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">All statuses</SelectItem>{(["Queued", "Sent", "Delivered", "Read", "Failed"] as const).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>}>
            <ul className="divide-y divide-border">
              {shown.map((l) => {
                const m = l.memberId ? byId.get(l.memberId) : undefined
                return (
                  <li key={l.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{EVENT_META[l.event].label} <span className="font-normal text-muted-foreground">→ {l.recipient === "Owner" ? "Owner" : m?.name}</span></p>
                      <p className="truncate text-xs text-muted-foreground">{fmtDateTime(l.sentAt)} · {l.recipient === "Owner" ? "owner" : maskPhone(l.recipient)}{l.providerMessageId ? ` · ${l.providerMessageId.slice(0, 18)}…` : ""}</p>
                      {l.error && <p className="mt-0.5 text-xs text-destructive">{l.error}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={l.status} />
                      {l.status === "Failed" && (l.retryable
                        ? <Button size="sm" variant="outline" className="h-7" onClick={() => { retryLog(l.id); toast.success("Message re-sent") }}><RefreshCw /> Retry</Button>
                        : <span className="text-xs text-muted-foreground">Permanent</span>)}
                    </div>
                  </li>
                )
              })}
            </ul>
          </Panel>
        </TabsContent>

        <TabsContent value="triggers">
          <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
            <Panel title="Notification triggers" sub="Sent in gym-local time (Asia/Kolkata)">
              <ul className="divide-y divide-border">
                {prefs.map((p) => (
                  <li key={p.event} className={`flex items-center gap-3 px-5 py-3 ${preview === p.event ? "bg-muted/40" : ""}`}>
                    <button className="min-w-0 flex-1 text-left" onClick={() => setPreview(p.event)}>
                      <p className="text-sm font-medium">{EVENT_META[p.event].label}</p>
                      <p className="text-xs text-muted-foreground">To {EVENT_META[p.event].recipient} · template <span className="font-mono">{p.template}</span></p>
                    </button>
                    <Switch checked={p.enabled} onCheckedChange={() => togglePref(p.event)} aria-label={`Enable ${EVENT_META[p.event].label}`} />
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Preview" sub={EVENT_META[preview].label}>
              <div className="bg-[#0b141a] p-5" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.04) 1px, transparent 0)", backgroundSize: "18px 18px" }}>
                <div className="max-w-[90%] rounded-lg rounded-tl-none bg-[#202c33] p-3 text-sm text-[#e9edef] shadow">
                  <p className="mb-1 text-xs font-semibold text-[#25D366]">{brand.fullName}</p>
                  {fill(EVENT_META[preview].template)}
                  <p className="mt-1 text-right text-[0.65rem] text-[#8696a0]">9:00 AM</p>
                </div>
              </div>
            </Panel>
          </div>
        </TabsContent>
      </Tabs>
    </>
  )
}
