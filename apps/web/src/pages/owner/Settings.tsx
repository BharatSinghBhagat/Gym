import { Check, Lock, PlugZap } from "lucide-react"
import { toast } from "sonner"
import { PageHeader, Panel } from "@/components/app/common"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { useStore } from "@/lib/store"
import { GymProfile } from "./GymProfile"
import { THEMES, useTheme, type ThemeName } from "@/lib/theme"
import { cn } from "@/lib/utils"

const SWATCH: Record<ThemeName, { bg: string; fg: string; accent: string; font: string; sample: string }> = {
  bold: { bg: "#11141a", fg: "#f6f2ea", accent: "#f2b630", font: "Anton, sans-serif", sample: "BECOME THE ALPHA YOU" },
  luxe: { bg: "#13110d", fg: "#f2ece0", accent: "#d4af6a", font: "'Cormorant Garamond Variable', serif", sample: "Strength, refined." },
}

export default function Settings() {
  const { theme, setTheme } = useTheme()
  const { expiringWindow, setExpiringWindow } = useStore()
  return (
    <>
      <PageHeader title="Gym settings" sub="Workspace profile, reminders, integrations and appearance." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Appearance" sub="Applies to the website, owner app and member portal" className="xl:col-span-2">
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            {THEMES.map((t) => {
              const s = SWATCH[t.id]
              const active = theme === t.id
              return (
                <button key={t.id} onClick={() => setTheme(t.id)} className={cn("group relative overflow-hidden rounded-xl border-2 text-left transition-all luxe:rounded-sm", active ? "border-primary" : "border-border hover:border-primary/40")} aria-pressed={active}>
                  <div className="p-5" style={{ background: s.bg, color: s.fg }}>
                    <div className="flex gap-1.5">{[s.accent, s.fg, "#555"].map((c) => <span key={c} className="size-4 rounded-full" style={{ background: c }} />)}</div>
                    <p className="mt-6 text-3xl leading-none" style={{ fontFamily: s.font }}>{s.sample.split(" ").slice(0, -1).join(" ")} <span style={{ color: s.accent, fontStyle: t.id === "luxe" ? "italic" : undefined }}>{s.sample.split(" ").slice(-1)}</span></p>
                    <span className="mt-5 inline-block rounded px-3 py-1.5 text-xs font-semibold" style={{ background: s.accent, color: s.bg }}>Join now</span>
                  </div>
                  <div className="flex items-center justify-between bg-card px-5 py-3">
                    <div><p className="font-semibold">{t.label}</p><p className="text-xs text-muted-foreground">{t.hint}</p></div>
                    {active && <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground"><Check className="size-4" /></span>}
                  </div>
                </button>
              )
            })}
          </div>
        </Panel>

        <GymProfile />

        <Panel title="Reminders & payments">
          <div className="grid gap-4 p-5">
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-medium">“Expiring soon” window</p><p className="text-xs text-muted-foreground">Used by the dashboard card and expiry tracker</p></div>
              <Select value={String(expiringWindow)} onValueChange={(v) => setExpiringWindow(Number(v))}><SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                <SelectContent>{[3, 7, 10, 14].map((n) => <SelectItem key={n} value={String(n)}>{n} days</SelectItem>)}</SelectContent></Select>
            </div>
            <div>
              <p className="text-sm font-medium">Reminder schedule</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {["7 days before", "3 days before", "1 day before", "On expiry"].map((d) => <span key={d} className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary">{d}</span>)}
              </div>
            </div>
            {[["Require UPI reference ID", "Members must enter a transaction ID for UPI payments", true], ["Allow payment screenshots", "Optional private upload · JPG/PNG/PDF up to 5 MB", true]].map(([t, d, v]) => (
              <div key={String(t)} className="flex items-center justify-between gap-3 border-t border-border pt-4">
                <div><p className="text-sm font-medium">{t}</p><p className="text-xs text-muted-foreground">{d}</p></div>
                <Switch defaultChecked={Boolean(v)} aria-label={String(t)} />
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="WhatsApp Business" sub="Meta Cloud API — paid, usage-based messaging" className="xl:col-span-2">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
            <div className="grid size-12 place-items-center rounded-xl bg-[#25D366]/15 text-[#25D366] luxe:rounded-full"><PlugZap /></div>
            <div className="flex-1">
              <p className="font-medium">Test number connected (sandbox)</p>
              <p className="text-sm text-muted-foreground">Production go-live needs Meta business verification, approved templates and webhook verification. Messaging charges are billed per gym and shown in the WhatsApp tab.</p>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground"><Lock className="size-3.5" /> Access tokens and phone-number IDs are stored server-side only — never in the browser.</p>
            </div>
            <Button variant="outline" onClick={() => toast.info("Connecting happens via the backend (Meta embedded signup)")}>Manage connection</Button>
          </div>
        </Panel>
      </div>
    </>
  )
}
