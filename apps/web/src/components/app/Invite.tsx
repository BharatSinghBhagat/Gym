import { Check, Copy, KeyRound, Loader2 } from "lucide-react"
import { useEffect, useState } from "react"
import { WhatsAppIcon } from "@/components/shared/SocialIcons"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { brand } from "@/config/brand"
import { ApiError } from "@/lib/api"
import { fmtDate } from "@/lib/dates"
import { useIssueInvite } from "@/lib/queries"
import type { Invite } from "@/lib/types"

export const joinLink = (code: string) => `${window.location.origin}/join?code=${encodeURIComponent(code)}`

/** Invite code + one-tap WhatsApp share. The code is shown only now — it can be re-issued later, not read back. */
export function InviteShare({ name, phone, invite }: { name: string; phone: string; invite: Invite }) {
  const [copied, setCopied] = useState(false)
  const msg = `Hi ${name.split(" ")[0]}! 💪 Welcome to ${brand.fullName}.\n\nSee your membership and send payments here:\n${joinLink(invite.code)}\n\nSign in with Google. If asked, your invite code is ${invite.code} (valid till ${fmtDate(invite.expiresAt.slice(0, 10))}).`
  const copy = async () => {
    try { await navigator.clipboard.writeText(msg); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* ignore */ }
  }
  return (
    <div className="grid gap-3 rounded-xl border border-primary/40 bg-primary/8 p-4 luxe:rounded-sm">
      <p className="flex items-center gap-2 text-xs font-semibold tracking-wider text-primary uppercase"><KeyRound className="size-4" /> App invite for {name}</p>
      <p className="headline text-center font-mono text-4xl tracking-widest">{invite.code}</p>
      <p className="text-center text-xs text-muted-foreground">One-time code · valid till {fmtDate(invite.expiresAt.slice(0, 10))} · they sign in with Google and it links to this member</p>
      <div className="grid grid-cols-2 gap-2">
        <Button asChild className="h-11 bg-[#25D366] font-semibold text-white hover:bg-[#1ebe5b]">
          <a href={`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noreferrer"><WhatsAppIcon /> Send on WhatsApp</a>
        </Button>
        <Button variant="outline" className="h-11" onClick={copy}>{copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy message"}</Button>
      </div>
    </div>
  )
}

/** Issues a fresh code for an existing member and shows the share card. */
export function InviteDialog({ member, onOpenChange }: { member?: { id: string; name: string; phone: string }; onOpenChange: (o: boolean) => void }) {
  const issue = useIssueInvite()
  const [invite, setInvite] = useState<Invite>()
  const [err, setErr] = useState<string>()
  useEffect(() => {
    setInvite(undefined); setErr(undefined)
    if (member) issue.mutateAsync(member.id).then(setInvite).catch((e) => setErr(e instanceof ApiError ? e.message : "Couldn't create the invite"))
  }, [member?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Dialog open={!!member} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="headline text-2xl">Send app invite</DialogTitle>
          <DialogDescription>A new code replaces any earlier one for {member?.name}.</DialogDescription>
        </DialogHeader>
        {invite && member ? <InviteShare name={member.name} phone={member.phone} invite={invite} />
          : err ? <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{err}</p>
          : <div className="grid h-40 place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>}
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Done</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
