import { ChevronLeft, ChevronRight, Clock, MapPin, Phone, Quote, Star, X } from "lucide-react"
import { AnimatePresence, motion } from "motion/react"
import { useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Logo } from "@/components/shared/Logo"
import { Reveal, SectionHeading } from "@/components/shared/Reveal"
import { FacebookIcon, InstagramIcon, WhatsAppIcon, YoutubeIcon } from "@/components/shared/SocialIcons"
import { ThemeToggle } from "@/components/shared/ThemeToggle"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { brand, whatsappLink } from "@/config/brand"
import { cn } from "@/lib/utils"

/* ───────── Gallery with lightbox ───────── */
const GALLERY = [
  { src: "g-1", alt: "Main training floor with the mural wall", tall: false },
  { src: "g-2", alt: "I can and I will pillar beside the squat rack", tall: true },
  { src: "g-3", alt: "Hexagon lights over the strength floor", tall: false },
  { src: "g-5", alt: "You can do it pillar by the window", tall: true },
  { src: "g-4", alt: "Lifting platform and dumbbell rack", tall: false },
  { src: "g-6", alt: "Cardio zone with city view", tall: false },
  { src: "g-8", alt: "Alpha Fitness Club mural at reception", tall: true },
  { src: "g-7", alt: "Smith machine and cable station", tall: false },
]
export function Gallery() {
  const [idx, setIdx] = useState<number | null>(null)
  const go = (d: number) => setIdx((i) => (i === null ? i : (i + d + GALLERY.length) % GALLERY.length))
  return (
    <section id="gallery" className="scroll-mt-20 py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Inside the club" title={<>See it. <span className="text-primary luxe:italic">Feel</span> it.</>} sub="Tap any photo to explore the floor." />
        <div className="mt-14 columns-2 gap-3 sm:gap-4 md:columns-3 lg:columns-4">
          {GALLERY.map((g, i) => (
            <Reveal key={g.src} delay={(i % 4) * 0.06} className="mb-3 break-inside-avoid sm:mb-4">
              <button
                onClick={() => setIdx(i)}
                className="group relative block w-full overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-primary luxe:rounded-sm"
                aria-label={`Open photo: ${g.alt}`}
              >
                <img src={`/images/${g.src}-sm.webp`} alt={g.alt} loading="lazy" decoding="async" className={cn("w-full object-cover transition-transform duration-700 group-hover:scale-105", g.tall ? "aspect-[3/4]" : "aspect-[4/3]")} />
                <span className="absolute inset-0 bg-primary/0 mix-blend-multiply transition-colors duration-500 group-hover:bg-primary/25" />
              </button>
            </Reveal>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {idx !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-black/95 p-4 backdrop-blur"
            onClick={() => setIdx(null)}
            role="dialog"
            aria-modal="true"
            onKeyDown={(e) => { if (e.key === "Escape") setIdx(null); if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1) }}
            tabIndex={-1}
            ref={(el) => el?.focus()}
          >
            <motion.img
              key={idx}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              src={`/images/${GALLERY[idx].src}.webp`}
              alt={GALLERY[idx].alt}
              className="max-h-[82vh] max-w-full rounded-lg object-contain"
              onClick={(e) => e.stopPropagation()}
            />
            <button className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-white/10 text-white" aria-label="Close" onClick={() => setIdx(null)}><X /></button>
            <button className="absolute left-3 grid size-11 place-items-center rounded-full bg-white/10 text-white sm:left-6" aria-label="Previous" onClick={(e) => { e.stopPropagation(); go(-1) }}><ChevronLeft /></button>
            <button className="absolute right-3 grid size-11 place-items-center rounded-full bg-white/10 text-white sm:right-6" aria-label="Next" onClick={(e) => { e.stopPropagation(); go(1) }}><ChevronRight /></button>
            <p className="absolute bottom-5 text-sm text-white/70">{idx + 1} / {GALLERY.length}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

/* ───────── Testimonials ───────── */
const REVIEWS = [
  // TODO: replace each result and text with the member's own words before going live
  { name: "Nishant", result: "−12 kg in 5 months", text: "I'd quit three gyms before this one. The vibe here keeps you coming back, and everyone pushes each other. I've never been this consistent." },
  { name: "Divya", result: "Fitter & more confident", text: "Clean, air-conditioned and never too crowded. I feel comfortable training here, and the cardio zone with the city view is my favourite spot." },
  { name: "Anamdeep", result: "Deadlift 140 → 210 kg", text: "Proper racks, calibrated plates and plenty of space to lift heavy. The equipment here is the real deal." },
]
export function Testimonials() {
  return (
    <section className="relative overflow-hidden border-y border-border bg-card/40 py-24 md:py-32">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Member stories" title={<>Real people. <span className="text-primary luxe:italic">Real</span> results.</>} />
        <div className="-mx-4 mt-14 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 [scrollbar-width:none]">
          {REVIEWS.map((r, i) => (
            <Reveal key={r.name} delay={i * 0.1} className="w-[85%] shrink-0 snap-center md:w-auto">
              <figure className="flex h-full flex-col rounded-2xl border border-border bg-background/60 p-7 luxe:rounded-sm">
                <Quote className="size-8 text-primary" />
                <div className="mt-4 flex gap-0.5 text-primary">{Array.from({ length: 5 }).map((_, k) => <Star key={k} className="size-4 fill-current" />)}</div>
                <blockquote className="mt-4 flex-1 text-foreground/85 luxe:font-display luxe:text-xl luxe:italic">“{r.text}”</blockquote>
                <figcaption className="mt-6 flex items-center justify-between border-t border-border pt-5">
                  <span className="font-semibold">{r.name}</span>
                  <span className="rounded-full bg-primary/15 px-3 py-1 text-xs font-semibold text-primary">{r.result}</span>
                </figcaption>
              </figure>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ───────── CTA band ───────── */
export function CtaBand() {
  return (
    <section className="relative isolate overflow-hidden">
      <img src="/images/cta.webp" alt="" aria-hidden className="absolute inset-0 -z-10 size-full object-cover" loading="lazy" />
      <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/95 via-black/80 to-black/40" />
      <div className="mx-auto flex max-w-7xl flex-col items-start gap-8 px-4 py-24 sm:px-6 md:flex-row md:items-center md:justify-between md:py-32">
        <Reveal>
          <p className="eyebrow mb-4">Limited offer</p>
          <h2 className="headline max-w-2xl text-5xl text-white md:text-7xl">
            Your first session is <span className="text-primary luxe:italic">on us</span>
          </h2>
          <p className="mt-4 max-w-lg text-white/70">Walk in, see the floor, try the equipment and pick the plan that suits you — your first visit is free.</p>
        </Reveal>
        <Reveal delay={0.15} className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          <Button asChild className="glow h-13 px-8 text-base font-semibold">
            <a href={whatsappLink("Hi! I'd like to book my free trial session.")} target="_blank" rel="noreferrer">
              <WhatsAppIcon /> Book free trial
            </a>
          </Button>
          <Button asChild variant="outline" className="h-13 border-white/25 bg-white/5 px-8 text-base text-white hover:bg-white/10">
            <a href={`tel:${brand.phone.replace(/\s/g, "")}`}><Phone /> Call us</a>
          </Button>
        </Reveal>
      </div>
    </section>
  )
}

/* ───────── Contact ───────── */
export function Contact() {
  // No backend needed: the enquiry opens in WhatsApp to the gym's number with the details typed in.
  const GOALS: Record<string, string> = { strength: "Build strength & muscle", fatloss: "Lose fat", fitness: "General fitness", pt: "Personal training" }
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    const name = String(data.get("name") ?? "").trim()
    const phone = String(data.get("phone") ?? "").replace(/\D/g, "").slice(-10)
    if (!/^[6-9]\d{9}$/.test(phone)) {
      toast.error("Please enter a valid 10-digit mobile number")
      return
    }
    const goal = GOALS[String(data.get("goal") ?? "")] ?? "General fitness"
    const note = String(data.get("message") ?? "").trim()
    const text = [
      `Hi! I'd like to book a free visit at ${brand.fullName}.`,
      `Name: ${name}`,
      `Mobile: ${phone.slice(0, 5)} ${phone.slice(5)}`,
      `Goal: ${goal}`,
      note && `Note: ${note}`,
    ].filter(Boolean).join("\n")
    const url = whatsappLink(text)
    if (!window.open(url, "_blank", "noopener")) window.location.href = url // popup blocked → same tab
    toast.success("WhatsApp is opening — just tap send.")
  }
  const info = [
    { icon: MapPin, label: "Visit", value: brand.address, href: `https://maps.google.com/?q=${encodeURIComponent(brand.address)}` },
    { icon: Phone, label: "Call", value: brand.phone, href: `tel:${brand.phone.replace(/\s/g, "")}` },
  ]
  return (
    <section id="contact" className="mx-auto grid max-w-7xl scroll-mt-20 gap-12 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-[1fr_1.1fr]">
      <div>
        <SectionHeading align="left" eyebrow="Get in touch" title={<>Start <span className="text-primary luxe:italic">today</span></>} sub="Drop your details and we will reach out to plan your first visit." />
        <div className="mt-10 space-y-5">
          {info.map((it) => (
            <Reveal key={it.label}>
              <a href={it.href} target={it.icon === MapPin ? "_blank" : undefined} rel="noreferrer" className="group flex items-start gap-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-border text-primary transition-colors group-hover:border-primary luxe:rounded-full"><it.icon className="size-5" /></span>
                <span>
                  <span className="block text-xs tracking-widest text-muted-foreground uppercase">{it.label}</span>
                  <span className="mt-0.5 block font-medium group-hover:text-primary">{it.value}</span>
                </span>
              </a>
            </Reveal>
          ))}
          <Reveal>
            <div className="flex items-start gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-lg border border-border text-primary luxe:rounded-full"><Clock className="size-5" /></span>
              <div className="flex-1">
                <span className="block text-xs tracking-widest text-muted-foreground uppercase">Hours</span>
                {brand.hours.map((h) => (
                  <div key={h.days} className="mt-1 flex justify-between gap-4 border-b border-dashed border-border pb-1 text-sm">
                    <span>{h.days}</span><span className="font-medium">{h.time}</span>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </div>

      <Reveal delay={0.1}>
        <form onSubmit={onSubmit} className="rounded-2xl border border-border bg-card p-6 sm:p-8 luxe:rounded-sm">
          <h3 className="headline text-3xl">Book a free visit</h3>
          <p className="mt-1 text-sm text-muted-foreground">Fill this in and tap the button. WhatsApp opens with your details ready to send to {brand.owner.name}.</p>
          <div className="mt-7 grid gap-5 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="c-name">Full name</Label>
              <Input id="c-name" name="name" required placeholder="Your name" className="h-11" autoComplete="name" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="c-phone">Mobile number</Label>
              <Input id="c-phone" name="phone" required inputMode="tel" placeholder="98765 43210" className="h-11" autoComplete="tel" />
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label>Your main goal</Label>
              <Select name="goal" defaultValue="strength">
                <SelectTrigger className="h-11 w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="strength">Build strength & muscle</SelectItem>
                  <SelectItem value="fatloss">Lose fat</SelectItem>
                  <SelectItem value="fitness">General fitness</SelectItem>
                  <SelectItem value="pt">Personal training</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="c-msg">Anything we should know? <span className="text-muted-foreground">(optional)</span></Label>
              <Textarea id="c-msg" name="message" rows={3} placeholder="Injuries, preferred timings…" />
            </div>
          </div>
          <Button type="submit" className="mt-7 h-12 w-full bg-[#25D366] text-base font-semibold text-white hover:bg-[#1ebe5b]">
            <WhatsAppIcon /> Send on WhatsApp
          </Button>
        </form>
      </Reveal>
    </section>
  )
}

/* ───────── Footer ───────── */
export function Footer() {
  return (
    <footer className="border-t border-border bg-card/40 pb-24 md:pb-0">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-4">
        <div className="md:col-span-2">
          <Logo full className="-ml-2 w-52" />
          <p className="mt-4 max-w-sm text-sm text-muted-foreground">{brand.fullName} — premium strength & conditioning in the heart of {brand.city}.</p>
          <div className="mt-5 flex gap-2">
            {[InstagramIcon, YoutubeIcon, FacebookIcon].map((I, i) => (
              <a key={i} href="#" aria-label="Social link" className="grid size-10 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:border-primary hover:text-primary"><I /></a>
            ))}
          </div>
        </div>
        <div>
          <h4 className="eyebrow mb-4">Explore</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            {["Programs", "Plans", "Gallery", "Contact"].map((l) => <li key={l}><a href={`#${l === "Plans" ? "plans" : l.toLowerCase()}`} className="hover:text-foreground">{l}</a></li>)}
          </ul>
        </div>
        <div>
          <h4 className="eyebrow mb-4">Members</h4>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li><Link to="/login" className="hover:text-foreground">Member login</Link></li>
            <li><a href={whatsappLink()} className="hover:text-foreground">WhatsApp support</a></li>
          </ul>
          <ThemeToggle showLabels className="mt-5 w-fit" />
        </div>
      </div>
      <div className="border-t border-border">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-muted-foreground sm:px-6">© {new Date().getFullYear()} {brand.fullName}. All rights reserved.</p>
      </div>
    </footer>
  )
}

/* ───────── Mobile sticky action bar ───────── */
export function MobileCtaBar() {
  return (
    <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-xl md:hidden">
      <div className="flex gap-2">
        <Button asChild variant="outline" className="h-12 flex-1">
          <a href={whatsappLink()} target="_blank" rel="noreferrer"><WhatsAppIcon className="text-[#25D366]" /> WhatsApp</a>
        </Button>
        <Button asChild className="h-12 flex-[1.4] font-semibold">
          <a href="#plans">Join now</a>
        </Button>
      </div>
    </div>
  )
}
