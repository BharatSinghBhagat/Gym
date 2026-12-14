import { motion, type HTMLMotionProps } from "motion/react"

/** Fade-up on scroll into view. */
export function Reveal({ delay = 0, y = 28, children, ...rest }: HTMLMotionProps<"div"> & { delay?: number; y?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-80px" }}
      transition={{ duration: 0.7, delay, ease: [0.22, 1, 0.36, 1] }}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export function SectionHeading({ eyebrow, title, sub, align = "center" }: { eyebrow: string; title: React.ReactNode; sub?: string; align?: "center" | "left" }) {
  return (
    <Reveal className={align === "center" ? "mx-auto max-w-2xl text-center" : "max-w-xl"}>
      <p className="eyebrow mb-4">{eyebrow}</p>
      <h2 className="headline text-4xl sm:text-5xl md:text-6xl">{title}</h2>
      {sub && <p className="mt-5 text-base text-muted-foreground sm:text-lg">{sub}</p>}
    </Reveal>
  )
}
