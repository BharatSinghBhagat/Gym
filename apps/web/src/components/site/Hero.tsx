import { ArrowDown, ArrowUpRight, Play } from "lucide-react"
import { motion, useScroll, useTransform } from "motion/react"
import { useRef } from "react"
import { CountUp } from "@/components/shared/CountUp"
import { WhatsAppIcon } from "@/components/shared/SocialIcons"
import { Button } from "@/components/ui/button"
import { brand, whatsappLink } from "@/config/brand"
import { useTheme } from "@/lib/theme"

const ease = [0.22, 1, 0.36, 1] as const

export function Hero() {
  const { theme } = useTheme()
  const copy = brand.tagline[theme]
  const ref = useRef<HTMLElement>(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] })
  const imgY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"])
  const fade = useTransform(scrollYProgress, [0, 0.7], [1, 0])

  return (
    <section id="top" ref={ref} className="grain relative flex min-h-[100svh] flex-col overflow-hidden">
      {/* Photo with slow Ken-Burns + parallax */}
      <motion.div style={{ y: imgY }} className="absolute inset-0">
        <motion.img
          key={theme}
          src={theme === "luxe" ? "/images/hero-alt.webp" : "/images/hero.webp"}
          srcSet={theme === "luxe" ? "/images/hero-alt-960.webp 960w, /images/hero-alt.webp 1600w" : "/images/hero-960.webp 960w, /images/hero.webp 1920w"}
          sizes="100vw"
          fetchPriority="high"
          decoding="async"
          alt="Alpha Fitness Club training floor under hexagon lights"
          initial={{ scale: 1.18, opacity: 0 }}
          animate={{ scale: 1.04, opacity: 1 }}
          transition={{ duration: 2.4, ease }}
          className="size-full object-cover object-[60%_center]"
        />
      </motion.div>
      <div className="absolute inset-0 bg-gradient-to-r from-background via-background/65 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/40" />
      <div className="absolute -top-40 -left-40 size-[36rem] rounded-full bg-primary/10 blur-[120px] luxe:bg-primary/[0.07]" />
      <div className="absolute -right-40 -bottom-40 size-[32rem] rounded-full bg-flame/15 blur-[140px] luxe:hidden" />

      <motion.div style={{ opacity: fade }} className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 pt-32 pb-12 sm:px-6">
        <motion.p
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8, delay: 0.3, ease }}
          className="eyebrow mb-6 flex items-center gap-3"
        >
          <span className="h-px w-10 bg-primary" />
          <span className="hidden sm:inline">Haldwani's premium training club</span>
          <span className="sm:hidden">Premium training club</span>
        </motion.p>

        <h1 className="headline max-w-4xl text-[3.4rem] sm:text-7xl md:text-8xl lg:text-[8.5rem]">
          {[copy.line1, copy.line2].map((line, i) => (
            <span key={line + theme} className="block overflow-hidden pb-[0.06em]">
              <motion.span
                initial={{ y: "110%" }}
                animate={{ y: 0 }}
                transition={{ duration: 1, delay: 0.45 + i * 0.14, ease }}
                className={
                  i === 1
                    ? "block text-primary luxe:italic luxe:font-normal"
                    : "block"
                }
              >
                {line}
              </motion.span>
            </span>
          ))}
        </h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.85, ease }}
          className="mt-7 max-w-xl text-base text-foreground/75 sm:text-lg"
        >
          {copy.sub}
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 1, ease }}
          className="mt-10 flex flex-wrap items-center gap-3"
        >
          <Button asChild className="glow h-13 w-full gap-2 px-7 text-base font-semibold sm:w-auto bold:uppercase bold:tracking-wide">
            <a href="#plans">
              Start your free trial <ArrowUpRight className="size-5" />
            </a>
          </Button>
          <Button asChild variant="outline" className="h-13 w-full gap-2 border-foreground/20 bg-background/30 px-6 text-base backdrop-blur sm:w-auto">
            <a href={whatsappLink()} target="_blank" rel="noreferrer">
              <WhatsAppIcon className="text-[#25D366]" /> Chat on WhatsApp
            </a>
          </Button>
          <a href="#gallery" className="ml-2 hidden items-center gap-3 text-sm font-medium text-foreground/80 hover:text-foreground md:flex">
            <span className="grid size-11 place-items-center rounded-full border border-foreground/25 backdrop-blur">
              <Play className="size-4 fill-current" />
            </span>
            Tour the club
          </a>
        </motion.div>
      </motion.div>

      {/* Stats strip */}
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.9, delay: 1.2, ease }}
        className="relative border-t border-border bg-background/40 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-2 px-4 sm:px-6 md:grid-cols-4">
          {brand.stats.map((s, i) => (
            <div key={s.label} className={`py-6 md:py-8 ${i % 2 ? "pl-6" : ""} md:pl-8 ${i > 0 ? "md:border-l md:border-border" : "md:pl-0"} ${i > 1 ? "border-t border-border md:border-t-0" : ""}`}>
              <div className="headline text-3xl text-foreground sm:text-4xl md:text-5xl">
                <CountUp to={s.value} suffix={s.suffix} decimals={"decimals" in s ? s.decimals : 0} />
              </div>
              <div className="mt-1 text-xs tracking-widest text-muted-foreground uppercase">{s.label}</div>
            </div>
          ))}
        </div>
      </motion.div>

      <a href="#programs" aria-label="Scroll down" className="absolute right-6 bottom-36 hidden flex-col items-center gap-3 text-[0.65rem] tracking-[0.3em] text-muted-foreground uppercase md:flex">
        <span className="[writing-mode:vertical-rl]">Scroll</span>
        <motion.span animate={{ y: [0, 8, 0] }} transition={{ repeat: Infinity, duration: 1.8 }}>
          <ArrowDown className="size-4" />
        </motion.span>
      </a>
    </section>
  )
}
