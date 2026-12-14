/**
 * Single place to rebrand the site. Replace these placeholder values with your gym's real details.
 * Photos live in /public/images — swap files with the same names to use your own gym photos.
 */
export const brand = {
  name: "Alpha",
  fullName: "Alpha Fitness Club",
  tagline: {
    bold: { line1: "Become the", line2: "alpha you", sub: "Serious equipment, flexible plans and a community that refuses to quit. Your transformation starts the moment you walk in." },
    luxe: { line1: "Strength,", line2: "refined.", sub: "A private-club training experience — immaculate facilities, serious equipment and plans that fit your schedule." },
  },
  phone: "+91 63958 53998",
  whatsapp: "916395853998", // international format, no + or spaces
  address: "Lalpur, Nayak RTO Road, near Shivalik International School, Haldwani, Uttarakhand",
  city: "Haldwani",
  owner: { name: "Karan", role: "Owner", photo: "/images/owner.webp" },
  upi: { id: "6395853998@ptyes", payee: "Karan Deep Singh", qr: "/images/upi-qr.png" },
  hours: [
    { days: "Monday – Saturday", time: "5:00 AM – 11:00 PM" },
    { days: "Sunday", time: "6:00 AM – 1:00 PM" },
  ],
  socials: { instagram: "#", youtube: "#", facebook: "#" },
  stats: [
    { value: 1200, suffix: "+", label: "Active members" },
    { value: 6, suffix: " days", label: "Open every week" },
    { value: 9000, suffix: " sq ft", label: "Training floor" },
    { value: 4.9, suffix: "★", label: "Google rating", decimals: 1 },
  ],
} as const

export const whatsappLink = (text = "Hi! I'd like to know more about memberships.") =>
  `https://wa.me/${brand.whatsapp}?text=${encodeURIComponent(text)}`
