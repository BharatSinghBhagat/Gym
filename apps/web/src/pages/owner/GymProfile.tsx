import { Loader2 } from "lucide-react"
import { useEffect, useState, type FormEvent } from "react"
import { toast } from "sonner"
import { Panel } from "@/components/app/common"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { useGym, useUpdateGym } from "@/lib/queries"

/** Gym workspace profile — saved via PATCH /api/gyms/current (owner only). */
export function GymProfile() {
  const { data: gym } = useGym()
  const update = useUpdateGym()
  const { refresh } = useAuth()
  const [name, setName] = useState("")
  const [address, setAddress] = useState("")
  const [contact, setContact] = useState("")
  useEffect(() => {
    if (!gym) return
    setName(gym.name); setAddress(gym.address ?? ""); setContact(gym.contactPhone?.replace("+91", "") ?? "")
  }, [gym])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await update.mutateAsync({ name: name.trim(), address: address.trim() || undefined, contactPhone: contact || undefined })
      await refresh() // gym name also appears in the session's gym list
      toast.success("Gym profile saved")
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't save")
    }
  }

  return (
    <Panel title="Gym profile">
      {!gym ? <Skeleton className="m-5 h-48" /> : (
        <form className="grid gap-4 p-5" onSubmit={submit}>
          <div className="grid gap-2"><Label htmlFor="g-n">Gym name</Label><Input id="g-n" className="h-10" value={name} onChange={(e) => setName(e.target.value)} minLength={2} required /></div>
          <div className="grid gap-2"><Label htmlFor="g-a">Address <span className="text-muted-foreground">(optional)</span></Label><Input id="g-a" className="h-10" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="grid gap-2">
              <Label htmlFor="g-p">Contact</Label>
              <div className="flex h-10 items-center rounded-lg border border-input bg-input/20 luxe:rounded-sm">
                <span className="border-r border-border px-2 text-sm text-muted-foreground">+91</span>
                <input id="g-p" inputMode="numeric" maxLength={10} className="h-full min-w-0 flex-1 bg-transparent px-2 text-sm outline-none" value={contact} onChange={(e) => setContact(e.target.value.replace(/\D/g, ""))} />
              </div>
            </div>
            <div className="grid gap-2"><Label>Timezone</Label><Input className="h-10" value={gym.timezone} disabled /></div>
            <div className="grid gap-2"><Label>Currency</Label><Input className="h-10" value={gym.currency} disabled /></div>
          </div>
          <Button type="submit" className="w-fit font-semibold" disabled={update.isPending}>{update.isPending && <Loader2 className="animate-spin" />} Save profile</Button>
        </form>
      )}
    </Panel>
  )
}
