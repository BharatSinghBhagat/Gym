import { Hero } from "@/components/site/Hero"
import { Navbar } from "@/components/site/Navbar"
import { About, Marquee, Plans, Programs, Results } from "@/components/site/Sections"
import { Contact, CtaBand, Footer, Gallery, MobileCtaBar, Testimonials } from "@/components/site/Sections2"

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <Navbar />
      <main>
        <Hero />
        <Marquee />
        <About />
        <Programs />
        <Results />
        <Plans />
        <Gallery />
        <Testimonials />
        <CtaBand />
        <Contact />
      </main>
      <Footer />
      <MobileCtaBar />
    </div>
  )
}
