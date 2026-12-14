import { ArrowUpRight, Check, Clock, Dumbbell, HeartPulse, ShieldCheck, Sparkles, Users } from "lucide-react"
import { motion } from "motion/react"
import { Reveal, SectionHeading } from "@/components/shared/Reveal"
import { Button } from "@/components/ui/button"
import { brand, whatsappLink } from "@/config/brand"
import { inr } from "@/lib/format"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

/* ───────── Marquee ───────── */
const DISCIPLINES = ["Strength", "HIIT", "Functional", "Mobility", "Personal Training", "Conditioning", "Boxing", "Core"]
export function Marquee() {
  const items = [...DISCIPLINES, ...DISCIPLINES]
  return (
    <div className="relative overflow-hidden border-y border-border bg-flame py-4 text-white luxe:bg-card luxe:text-primary">
      <div className="flex w-max animate-marquee gap-10">
        {items.map((d, i) => (
          <span key={i} className="headline flex items-center gap-10 text-2xl whitespace-nowrap sm:text-3xl luxe:italic">
            {d}
            <Sparkles className="size-5 opacity-70" />
          </span>
        ))}
      </div>
    </div>
  )
}

/* ───────── About / Facility ───────── */
const FEATURES = [
  { icon: Dumbbell, title: "Serious equipment", text: "Smith machine, plate-loaded machines, a full dumbbell rack and a lifting platform." },
  { icon: Users, title: "Flexible plans", text: "1, 3, 6 or 12 months — pick what suits you, no joining fee." },
  { icon: Clock, title: "Open 18 hours", text: "5 AM to 11 PM, six days a week — train on your schedule." },
  { icon: ShieldCheck, title: "Comfortable & safe", text: "Air-conditioned floor, lockers and CCTV — train without worry." },
]
export function About() {
  return (
    <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-4 py-24 sm:px-6 md:py-32 lg:grid-cols-2">
      <Reveal className="relative">
        <div className="relative aspect-[4/5] overflow-hidden rounded-2xl luxe:rounded-sm">
          <img src="/images/facility.webp" alt="Alpha Fitness Club reception with the hand-painted mural wall" className="size-full object-cover" loading="lazy" />
          <div className="absolute inset-0 bg-gradient-to-t from-background/60 to-transparent" />
        </div>
        <motion.div
          initial={{ opacity: 0, x: 40 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, delay: 0.2 }}
          className="absolute -right-2 -bottom-8 w-1/2 overflow-hidden rounded-xl border-4 border-background shadow-2xl sm:-right-8 luxe:rounded-sm"
        >
          <img src="/images/dumbbells.webp" alt="Full dumbbell rack at Alpha Fitness Club" className="aspect-square size-full object-cover" loading="lazy" />
        </motion.div>
        <div className="glow absolute top-8 -left-3 rounded-xl bg-primary px-5 py-4 text-primary-foreground sm:-left-8 luxe:rounded-sm">
          <div className="headline text-4xl">₹1000</div>
          <div className="text-xs font-semibold tracking-wider uppercase">a month<br />to start</div>
        </div>
      </Reveal>

      <div>
        <SectionHeading
          align="left"
          eyebrow="The club"
          title={<>Built for people who <span className="text-primary luxe:italic">show up</span></>}
          sub="A big, bright training floor in Lalpur with city views — no gimmicks, no crowds at the racks. Just the right equipment and an atmosphere that pushes you further."
        />
        <div className="mt-10 grid gap-6 sm:grid-cols-2">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 0.08} className="group">
              <div className="mb-3 grid size-11 place-items-center rounded-lg border border-primary/30 bg-primary/10 text-primary transition-colors group-hover:bg-primary group-hover:text-primary-foreground luxe:rounded-full">
                <f.icon className="size-5" />
              </div>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{f.text}</p>
            </Reveal>
          ))}
        </div>
        <Reveal delay={0.2}>
          <div className="mt-10 flex items-center gap-5 rounded-2xl border border-border bg-card/60 p-4 pr-6 luxe:rounded-sm">
            <img src={brand.owner.photo} alt={`${brand.owner.name}, ${brand.owner.role} of ${brand.fullName}`} loading="lazy" className="h-28 w-20 shrink-0 rounded-xl object-cover object-top sm:h-32 sm:w-24 luxe:rounded-sm" />
            <div className="min-w-0">
              <p className="text-xs font-semibold tracking-widest text-primary uppercase">Meet the owner</p>
              <h3 className="headline mt-1 text-3xl">{brand.owner.name}</h3>
              <p className="text-sm text-muted-foreground">{brand.owner.role}, {brand.fullName}</p>
              <p className="mt-2 text-sm text-muted-foreground">Questions about plans or the gym? Talk to {brand.owner.name} directly.</p>
              <a href={whatsappLink(`Hi ${brand.owner.name}! I'd like to know more about Alpha Fitness Club.`)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
                Message on WhatsApp <ArrowUpRight className="size-4" />
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/* ───────── Programs (bento) ───────── */
const PROGRAMS = [
  { img: "prog-strength", title: "Strength & Powerlifting", text: "Racks, platforms and plates for squat, bench and deadlift.", span: "md:col-span-2 md:row-span-2" },
  { img: "prog-hiit", title: "HIIT & Conditioning", text: "Heavy bag, speed ball and circuits to build your engine.", span: "" },
  { img: "prog-functional", title: "Olympic Lifting", text: "Lifting platform and bumper plates for cleans, snatches and deadlifts.", span: "" },
  { img: "prog-pt", title: "Weight Loss", text: "Cardio, circuits and free weights to burn fat at your own pace.", span: "md:col-span-2" },
  { img: "prog-core", title: "Machines & Isolation", text: "Selectorised machines to train every muscle safely.", span: "" },
  { img: "prog-cardio", title: "Cardio Zone", text: "Treadmills, cross-trainer and spin bikes facing the window.", span: "" },
]
export function Programs() {
  return (
    <section id="programs" className="mx-auto max-w-7xl scroll-mt-20 px-4 py-24 sm:px-6 md:py-32">
      <SectionHeading eyebrow="Programs" title={<>Train with <span className="text-primary luxe:italic">purpose</span></>} sub="Six disciplines, one goal: measurable progress you can feel every week." />
      <div className="mt-14 grid auto-rows-[260px] gap-4 md:grid-cols-4 md:auto-rows-[240px]">
        {PROGRAMS.map((p, i) => (
          <Reveal key={p.title} delay={(i % 3) * 0.08} className={cn("group relative overflow-hidden rounded-2xl luxe:rounded-sm", p.span)}>
            <img src={`/images/${p.img}.webp`} alt={p.title} loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-110" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/5 transition-opacity group-hover:opacity-90" />
            <div className="absolute inset-0 ring-1 ring-white/10 ring-inset transition-all group-hover:ring-primary/60 luxe:rounded-sm" />
            <span className="absolute top-5 left-5 font-mono text-xs text-white/60">0{i + 1}</span>
            <span className="absolute top-4 right-4 grid size-10 -rotate-45 place-items-center rounded-full bg-primary text-primary-foreground opacity-0 transition-all duration-500 group-hover:rotate-0 group-hover:opacity-100">
              <ArrowUpRight className="size-5" />
            </span>
            <div className="absolute inset-x-0 bottom-0 p-6">
              <h3 className={cn("headline text-white", i === 0 ? "text-4xl md:text-5xl" : "text-2xl md:text-3xl")}>{p.title}</h3>
              <p className="mt-2 max-w-md translate-y-2 text-sm text-white/75 opacity-80 transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100">{p.text}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/* ───────── Plans (reads live plans from the owner's store) ───────── */
const PERKS: Record<string, string[]> = {
  Monthly: ["Full gym floor access", "Locker & shower", "Fitness assessment"],
  Quarterly: ["Everything in Monthly", "Unlimited group classes", "Diet consultation"],
  "Half-Yearly": ["Everything in Quarterly", "2 personal training sessions", "Body composition scans"],
  Yearly: ["Everything in Half-Yearly", "6 personal training sessions", "4 guest passes", "Priority booking"],
}
export function Plans() {
  const { plans } = useStore()
  const active = plans.filter((p) => p.active).sort((a, b) => a.fee - b.fee)
  const popular = active.find((p) => p.name === "Quarterly")?.id ?? active[1]?.id
  return (
    <section id="plans" className="relative scroll-mt-20 overflow-hidden py-24 md:py-32">
      <div className="absolute top-1/2 left-1/2 size-[50rem] -translate-1/2 rounded-full bg-primary/[0.06] blur-[140px]" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6">
        <SectionHeading eyebrow="Membership" title={<>Simple plans. <span className="text-primary luxe:italic">Serious</span> results.</>} sub="No joining fee, no lock-in surprises. Pay by cash or UPI at the front desk — track everything in the member app." />
        <div className={cn("mt-16 grid gap-5 sm:grid-cols-2", active.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3")}>
          {active.map((p, i) => {
            const isPop = p.id === popular
            const months = p.durationUnit === "months" ? p.durationValue : p.durationValue / 30
            const perMonth = Math.round(p.fee / months)
            const base = active[0] ? active[0].fee / (active[0].durationUnit === "months" ? active[0].durationValue : active[0].durationValue / 30) : perMonth
            const save = Math.round((1 - perMonth / base) * 100)
            return (
              <Reveal key={p.id} delay={i * 0.08} className="h-full">
                <div
                  className={cn(
                    "relative flex h-full flex-col rounded-2xl border p-7 transition-all duration-500 hover:-translate-y-1.5 luxe:rounded-sm",
                    isPop ? "glow border-primary bg-card" : "border-border bg-card/60 hover:border-primary/40",
                  )}
                >
                  {isPop && (
                    <span className="absolute -top-3 left-7 rounded-full bg-primary px-3 py-1 text-[0.65rem] font-bold tracking-widest text-primary-foreground uppercase luxe:rounded-sm">
                      Most popular
                    </span>
                  )}
                  <h3 className="headline text-3xl">{p.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{p.description}</p>
                  <div className="mt-7 flex items-end gap-1">
                    <span className="headline text-5xl text-foreground">{inr(p.fee)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
                    {inr(perMonth)}/month
                    {save > 0 && <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">Save {save}%</span>}
                  </div>
                  <div className="my-7 gold-rule opacity-50" />
                  <ul className="flex-1 space-y-3 text-sm">
                    {(PERKS[p.name] ?? ["Full gym floor access", "Locker & shower"]).map((perk) => (
                      <li key={perk} className="flex items-start gap-2.5">
                        <Check className="mt-0.5 size-4 shrink-0 text-primary" /> {perk}
                      </li>
                    ))}
                  </ul>
                  <Button asChild variant={isPop ? "default" : "outline"} className="mt-8 h-11 font-semibold">
                    <a href={whatsappLink(`Hi! I'd like to join with the ${p.name} plan (${inr(p.fee)}).`)} target="_blank" rel="noreferrer">
                      Choose {p.name}
                    </a>
                  </Button>
                </div>
              </Reveal>
            )
          })}
        </div>
        <Reveal delay={0.1}>
          <div className="mx-auto mt-12 flex max-w-3xl flex-col items-center gap-6 rounded-2xl border border-border bg-card/60 p-6 sm:flex-row sm:p-8 luxe:rounded-sm">
            <img src={brand.upi.qr} alt={`UPI QR code for ${brand.fullName}`} loading="lazy" className="w-40 shrink-0 rounded-xl bg-white p-1" />
            <div className="text-center sm:text-left">
              <p className="text-xs font-semibold tracking-widest text-primary uppercase">Pay by UPI</p>
              <h3 className="headline mt-1 text-3xl">Scan &amp; pay with any UPI app</h3>
              <p className="mt-2 text-sm text-muted-foreground">
                GPay, PhonePe, Paytm or BHIM. UPI ID: <span className="font-semibold text-foreground select-all">{brand.upi.id}</span>
              </p>
              <p className="mt-1 text-sm text-muted-foreground">After paying, send the screenshot on WhatsApp so we can activate your plan.</p>
              <Button asChild variant="outline" className="mt-4 h-10 font-semibold">
                <a href={whatsappLink("Hi! I've paid by UPI for my membership. Sharing the screenshot.")} target="_blank" rel="noreferrer">Send payment screenshot</a>
              </Button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

/* ───────── Why-us strip ───────── */
export function Results() {
  const items = [
    { icon: HeartPulse, k: "92%", v: "members hit their 90-day goal" },
    { icon: Dumbbell, k: "40+", v: "stations, zero waiting" },
    { icon: Users, k: "₹833", v: "a month on longer plans" },
  ]
  return (
    <section className="border-y border-border bg-card/40">
      <div className="mx-auto grid max-w-7xl gap-px px-4 sm:grid-cols-3 sm:px-6">
        {items.map((it, i) => (
          <Reveal key={it.k} delay={i * 0.1} className="flex items-center gap-5 py-10 sm:px-6">
            <it.icon className="size-9 shrink-0 text-primary" strokeWidth={1.5} />
            <div>
              <div className="headline text-4xl">{it.k}</div>
              <div className="text-sm text-muted-foreground">{it.v}</div>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}
