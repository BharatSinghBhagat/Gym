import { FirebaseError } from "firebase/app"
import { GoogleAuthProvider, RecaptchaVerifier, signInWithPhoneNumber, signInWithPopup, signInWithRedirect, type ConfirmationResult } from "firebase/auth"
import { ArrowLeft, ArrowRight, Building2, Loader2, ShieldCheck, User } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { SetupNeeded } from "@/components/app/RequireRole"
import { Logo } from "@/components/shared/Logo"
import { ThemeToggle } from "@/components/shared/ThemeToggle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { brand } from "@/config/brand"
import { useAuth } from "@/lib/auth"
import { authEmulatorUrl, firebaseAuth, firebaseConfigured } from "@/lib/firebase"
import { cn } from "@/lib/utils"

const GoogleIcon = () => (
  <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.4 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z" />
  </svg>
)

const FB_ERRORS: Record<string, string> = {
  "auth/invalid-phone-number": "That mobile number doesn't look right.",
  "auth/too-many-requests": "Too many attempts. Please wait a few minutes and try again.",
  "auth/invalid-verification-code": "Incorrect OTP. Check the code and try again.",
  "auth/code-expired": "This OTP has expired. Request a new one.",
  "auth/quota-exceeded": "SMS quota exceeded for today. Try again later or use a test number.",
  "auth/captcha-check-failed": "Security check failed. Refresh the page and try again.",
  "auth/unauthorized-domain": "This website address isn't authorised in Firebase (Authentication → Settings → Authorized domains).",
  "auth/operation-not-allowed": "This sign-in method isn't enabled in the Firebase console.",
  "auth/popup-closed-by-user": "Google sign-in was closed before finishing.",
  "auth/billing-not-enabled": "Real SMS needs billing enabled on the Firebase project. Use a test phone number for now.",
}
/** Phone OTP costs money per SMS, so production uses Google only. The demo (emulator) keeps phone sign-in. */
const PHONE_LOGIN = !!authEmulatorUrl || import.meta.env.VITE_PHONE_LOGIN === "true"

const fbMessage = (e: unknown) => (e instanceof FirebaseError ? FB_ERRORS[e.code] ?? e.message.replace("Firebase: ", "") : "Something went wrong")

export default function Login() {
  const [params] = useSearchParams()
  const [role, setRole] = useState<"member" | "owner">(params.get("role") === "owner" ? "owner" : "member")
  const [step, setStep] = useState<"phone" | "otp">("phone")
  const [phone, setPhone] = useState("")
  const [otp, setOtp] = useState("")
  const [busy, setBusy] = useState(false)
  const [demoCode, setDemoCode] = useState<string>()
  const confirmation = useRef<ConfirmationResult | null>(null)
  const verifier = useRef<RecaptchaVerifier | null>(null)
  const { status, gymFor, me } = useAuth()
  const nav = useNavigate()

  // Once signed in (and /auth/complete has run) route by role.
  useEffect(() => {
    if (status !== "signedIn") return
    const invite = params.get("invite")
    if (invite) return void nav(`/join?code=${encodeURIComponent(invite)}`, { replace: true })
    // Route by what the ACCOUNT is (decided by the API), not by which login link was used:
    // an owner email always lands on the owner dashboard, everyone else on the member app.
    const next = params.get("next")
    if (gymFor("owner")) nav(next?.startsWith("/owner") ? next : "/owner", { replace: true })
    else if (me?.canCreateGym) nav("/onboarding", { replace: true })
    else nav(next?.startsWith("/member") ? next : "/member", { replace: true })
  }, [status]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => { verifier.current?.clear() }, [])

  if (!firebaseConfigured) return <SetupNeeded />

  const getVerifier = () => {
    if (!verifier.current) verifier.current = new RecaptchaVerifier(firebaseAuth(), "recaptcha-container", { size: "invisible" })
    return verifier.current
  }

  const sendOtp = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^[6-9]\d{9}$/.test(phone)) return toast.error("Enter a valid 10-digit Indian mobile number")
    setBusy(true)
    try {
      confirmation.current = await signInWithPhoneNumber(firebaseAuth(), `+91${phone}`, getVerifier())
      setStep("otp")
      toast.success(`OTP sent to +91 ${phone}`)
      if (authEmulatorUrl) setDemoCode(await fetchDemoCode(`+91${phone}`))
    } catch (err) {
      verifier.current?.clear()
      verifier.current = null
      toast.error(fbMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const verify = async (e: FormEvent) => {
    e.preventDefault()
    if (!confirmation.current || otp.length !== 6) return
    setBusy(true)
    try {
      await confirmation.current.confirm(otp) // AuthProvider picks it up and calls /auth/complete
    } catch (err) {
      toast.error(fbMessage(err))
      setBusy(false)
    }
  }

  const google = async () => {
    setBusy(true)
    try {
      await signInWithPopup(firebaseAuth(), new GoogleAuthProvider())
    } catch (err) {
      if (err instanceof FirebaseError && err.code === "auth/popup-blocked") await signInWithRedirect(firebaseAuth(), new GoogleAuthProvider())
      else { toast.error(fbMessage(err)); setBusy(false) }
    }
  }

  const loading = busy || status === "loading"

  return (
    <div className="grid min-h-svh lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block">
        <motion.img initial={{ scale: 1.12 }} animate={{ scale: 1 }} transition={{ duration: 2 }} src="/images/auth.webp" alt="" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/20" />
        <div className="absolute inset-x-0 bottom-0 p-12">
          <p className="eyebrow mb-4">{brand.fullName}</p>
          <h2 className="headline max-w-md text-6xl text-white">Every rep <span className="text-primary luxe:italic">counts.</span></h2>
          <p className="mt-4 max-w-md text-white/70">Track your membership, renewals and payments — all in one place.</p>
        </div>
      </div>

      <div className="relative flex flex-col px-4 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Website</Link>
          <ThemeToggle />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <Logo className="mb-10" />
          {authEmulatorUrl && step === "phone" && (
            <div className="mb-6 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs luxe:rounded-sm">
              <p className="font-semibold text-warning">Demo mode — sample data, no real SMS</p>
              <p className="mt-1 text-foreground/80">Owner: <button type="button" className="font-mono underline" onClick={() => { setRole("owner"); setPhone("6395853998") }}>63958 53998</button> · Member: <button type="button" className="font-mono underline" onClick={() => { setRole("member"); setPhone("9811111111") }}>98111 11111</button></p>
            </div>
          )}
          <h1 className="headline text-4xl sm:text-5xl">{step === "otp" ? "Verify OTP" : role === "owner" && !authEmulatorUrl ? "Owner sign-in" : "Welcome back"}</h1>
          <p className="mt-2 text-muted-foreground">
            {step === "phone"
              ? role === "owner" ? "For the gym owner only. Members, please use the normal sign-in."
                : params.get("invite") ? <>You've been invited to {brand.fullName}. Sign in with Google to see your membership.</>
                : PHONE_LOGIN ? "Sign in with the mobile number your gym registered." : "Sign in with your Google account."
              : <>Enter the 6-digit code sent to <span className="text-foreground">+91 {phone}</span></>}
          </p>

          {/* Role switch only in the demo. On the real site members never see an owner option; the owner uses /login?role=owner.
              Access is decided by the API (owner role in the database), never by this choice. */}
          {authEmulatorUrl && <div className="mt-8 grid grid-cols-2 gap-2 rounded-xl border border-border p-1 luxe:rounded-sm">
            {([["member", "Member", User], ["owner", "Gym owner", Building2]] as const).map(([id, label, Icon]) => (
              <button key={id} onClick={() => setRole(id)} className={cn("relative flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors luxe:rounded-sm", role === id ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
                {role === id && <motion.span layoutId="role-pill" className="absolute inset-0 rounded-lg bg-primary luxe:rounded-sm" />}
                <Icon className="relative size-4" /><span className="relative">{label}</span>
              </button>
            ))}
          </div>}

          <AnimatePresence mode="wait">
            {step === "phone" ? (
              <motion.form key="phone" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} onSubmit={sendOtp} className="mt-6 grid gap-4">
                {PHONE_LOGIN && (
                  <>
                    <div className="grid gap-2">
                      <Label htmlFor="phone">Mobile number</Label>
                      <div className="flex h-12 items-center rounded-lg border border-input bg-input/20 focus-within:ring-3 focus-within:ring-ring/50 luxe:rounded-sm">
                        <span className="border-r border-border px-3 text-sm text-muted-foreground">+91</span>
                        <input id="phone" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} placeholder="98765 43210" className="h-full flex-1 bg-transparent px-3 text-base outline-none" />
                      </div>
                    </div>
                    <Button type="submit" disabled={loading} className="h-12 text-base font-semibold">{loading ? <Loader2 className="animate-spin" /> : <>Send OTP <ArrowRight /></>}</Button>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground"><span className="h-px flex-1 bg-border" />or<span className="h-px flex-1 bg-border" /></div>
                  </>
                )}
                <Button type="button" variant={PHONE_LOGIN ? "outline" : "default"} disabled={loading} className={cn("h-12 text-base", !PHONE_LOGIN && "bg-white font-semibold text-neutral-900 hover:bg-white/90")} onClick={google}>{loading && !PHONE_LOGIN ? <Loader2 className="animate-spin" /> : <GoogleIcon />} Continue with Google</Button>
                {role === "member" && !PHONE_LOGIN && <p className="text-center text-xs text-muted-foreground">New member? Open the invite link the gym sent you on WhatsApp, or enter your code after signing in.</p>}
              </motion.form>
            ) : (
              <motion.form key="otp" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} onSubmit={verify} className="mt-6 grid gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="otp">One-time password</Label>
                  <Input id="otp" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} placeholder="••••••" className="h-12 text-center font-mono text-2xl tracking-[0.6em]" />
                </div>
                {demoCode && (
                  <button type="button" onClick={() => setOtp(demoCode)} className="rounded-lg border border-dashed border-primary/60 bg-primary/10 p-3 text-left text-sm luxe:rounded-sm">
                    Demo mode — your code is <b className="font-mono tracking-widest text-primary">{demoCode}</b> <span className="text-muted-foreground">(tap to fill)</span>
                  </button>
                )}
                <Button type="submit" disabled={loading || otp.length !== 6} className="h-12 text-base font-semibold">{loading ? <Loader2 className="animate-spin" /> : "Verify & sign in"}</Button>
                <button type="button" onClick={() => { setStep("phone"); setOtp("") }} className="text-sm text-muted-foreground hover:text-foreground">Change number</button>
              </motion.form>
            )}
          </AnimatePresence>

          <p className="mt-8 flex items-start gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /> Secured by Firebase Authentication. We never see your password{PHONE_LOGIN ? " or OTP" : ""}.
          </p>
          <div id="recaptcha-container" />
        </div>
      </div>
    </div>
  )
}

/** Demo only: the Firebase Auth emulator exposes the codes it "sent". Never available with real Firebase. */
async function fetchDemoCode(phone: string): Promise<string | undefined> {
  const project = import.meta.env.VITE_FIREBASE_PROJECT_ID as string
  for (let i = 0; i < 10; i++) {
    try {
      const r = await fetch(`${authEmulatorUrl}/emulator/v1/projects/${project}/verificationCodes`)
      const d = (await r.json()) as { verificationCodes?: { phoneNumber: string; code: string }[] }
      const c = d.verificationCodes?.filter((v) => v.phoneNumber === phone).pop()
      if (c) return c.code
    } catch { /* retry */ }
    await new Promise((res) => setTimeout(res, 300))
  }
  return undefined
}
