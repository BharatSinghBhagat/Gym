import { Building2, Loader2, LogOut } from "lucide-react"
import { useState, type FormEvent } from "react"
import { Navigate, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { SetupNeeded, Spinner } from "@/components/app/RequireRole"
import { Logo } from "@/components/shared/Logo"
import { ThemeToggle } from "@/components/shared/ThemeToggle"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ApiError, gymSelection } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { firebaseConfigured } from "@/lib/firebase"
import { useCreateGym } from "@/lib/queries"
import { brand } from "@/config/brand"

/** First run for a new owner: create the gym workspace (PRD §4.1). */
export default function Onboarding() {
  const { status, me, gymFor, refresh, signOut } = useAuth()
  const create = useCreateGym()
  const nav = useNavigate()
  const [name, setName] = useState<string>(brand.fullName)
  const [ownerName, setOwnerName] = useState(me?.user?.name ?? "")
  const [contact, setContact] = useState(me?.user?.phone?.replace("+91", "") ?? brand.phone.replace(/\D/g, "").slice(-10))
  const [address, setAddress] = useState<string>(brand.address)
  const [seed, setSeed] = useState(true)

  if (!firebaseConfigured) return <SetupNeeded />
  if (status === "loading") return <Spinner />
  if (status !== "signedIn") return <Navigate to="/login?role=owner" replace />
  if (gymFor("owner")) return <Navigate to="/owner" replace />
  if (!me?.canCreateGym) return <Navigate to="/member" replace /> // only an approved owner email may set up the gym

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const gym = await create.mutateAsync({
        name: name.trim(),
        ownerName: ownerName.trim() || undefined,
        contactPhone: contact || undefined,
        address: address.trim() || undefined,
        seedDefaultPlans: seed,
      })
      gymSelection.set(gym.id)
      await refresh()
      toast.success(`${gym.name} is ready!`)
      nav("/owner", { replace: true })
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't create the gym")
    }
  }

  return (
    <div className="min-h-svh px-4 py-6">
      <div className="mx-auto flex max-w-lg items-center justify-between">
        <Logo />
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button variant="ghost" size="icon-lg" aria-label="Sign out" onClick={() => signOut()}><LogOut /></Button>
        </div>
      </div>
      <form onSubmit={submit} className="mx-auto mt-12 max-w-lg">
        <div className="grid size-14 place-items-center rounded-2xl bg-primary/12 text-primary luxe:rounded-full"><Building2 className="size-7" /></div>
        <p className="eyebrow mt-6">Step 1 of 1</p>
        <h1 className="headline mt-2 text-4xl sm:text-5xl">Set up your gym</h1>
        <p className="mt-2 text-muted-foreground">Signed in as {me?.user?.phone ?? me?.user?.email}. You'll be the owner of this workspace.</p>

        <div className="mt-8 grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-6 luxe:rounded-sm">
          <div className="grid gap-2"><Label htmlFor="g-name">Gym name</Label><Input id="g-name" required minLength={2} maxLength={80} className="h-11" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Iron Temple Fitness" autoFocus /></div>
          <div className="grid gap-2"><Label htmlFor="g-owner">Your name</Label><Input id="g-owner" className="h-11" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></div>
          <div className="grid gap-2">
            <Label htmlFor="g-phone">Gym contact number</Label>
            <div className="flex h-11 items-center rounded-lg border border-input bg-input/20 luxe:rounded-sm">
              <span className="border-r border-border px-3 text-sm text-muted-foreground">+91</span>
              <input id="g-phone" inputMode="numeric" maxLength={10} value={contact} onChange={(e) => setContact(e.target.value.replace(/\D/g, ""))} className="h-full flex-1 bg-transparent px-3 outline-none" />
            </div>
          </div>
          <div className="grid gap-2"><Label htmlFor="g-addr">Address <span className="text-muted-foreground">(optional)</span></Label><Input id="g-addr" className="h-11" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <label className="flex items-start gap-3 text-sm">
            <Checkbox checked={seed} onCheckedChange={(c) => setSeed(!!c)} className="mt-0.5" />
            <span>Add starter plans <span className="block text-xs text-muted-foreground">Monthly ₹1,000 · Quarterly ₹2,500 · Yearly ₹8,000 — edit anytime.</span></span>
          </label>
          <p className="text-xs text-muted-foreground">Timezone: Asia/Kolkata · Currency: INR</p>
        </div>

        <Button type="submit" disabled={create.isPending || name.trim().length < 2} className="mt-6 h-12 w-full text-base font-semibold">
          {create.isPending ? <Loader2 className="animate-spin" /> : "Create my gym"}
        </Button>
      </form>
    </div>
  )
}
