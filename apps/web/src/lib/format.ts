const inrFmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 })
const numFmt = new Intl.NumberFormat("en-IN")

export const inr = (n: number) => inrFmt.format(n)
export const num = (n: number) => numFmt.format(n)

export const formatPhone = (p: string) => `+91 ${p.slice(0, 5)} ${p.slice(5)}`
export const maskPhone = (p: string) => `+91 ${p.slice(0, 2)}••• ••${p.slice(7)}`

export const initials = (name: string) =>
  name
    .split(" ")
    .map((s) => s[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()

export const planDuration = (value: number, unit: "days" | "months") =>
  unit === "months" ? `${value} month${value > 1 ? "s" : ""}` : `${value} day${value > 1 ? "s" : ""}`
