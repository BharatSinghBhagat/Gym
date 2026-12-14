// Seeds a realistic demo gym THROUGH THE REAL API (same validation + business rules as production).
// Sign-in uses the Firebase Auth emulator's REST endpoints — no real Firebase or SMS involved.

const EMU = process.env.EMU ?? "http://127.0.0.1:9099"
const API = process.env.API ?? "http://localhost:3000/api"
const PROJECT = process.env.PROJECT ?? "demo-forge"

async function http(method, url, body, token) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${JSON.stringify(data.message ?? data)}`)
  return data
}

/** Phone sign-in against the emulator: send code → read it from the emulator → confirm. */
async function signIn(phone) {
  const s = await http("POST", `${EMU}/identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=demo`, { phoneNumber: phone, recaptchaToken: "demo" })
  const codes = await http("GET", `${EMU}/emulator/v1/projects/${PROJECT}/verificationCodes`)
  const code = codes.verificationCodes.filter((c) => c.phoneNumber === phone).pop().code
  const r = await http("POST", `${EMU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=demo`, { sessionInfo: s.sessionInfo, code })
  return r.idToken
}

/* Same inclusive end-date rule as the API (apps/api/src/common/dates.ts). */
const d = (s) => new Date(`${s}T00:00:00Z`)
const iso = (x) => x.toISOString().slice(0, 10)
const addDays = (s, n) => { const x = d(s); x.setUTCDate(x.getUTCDate() + n); return iso(x) }
const addMonths = (s, n) => {
  const x = d(s), day = x.getUTCDate()
  x.setUTCDate(1); x.setUTCMonth(x.getUTCMonth() + n)
  x.setUTCDate(Math.min(day, new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + 1, 0)).getUTCDate()))
  return iso(x)
}
const endDate = (start, months) => addDays(addMonths(start, months), -1)
/** Latest start date whose period (of `months`) ends on or before `end`. */
function startEndingOn(end, months) {
  let s = addMonths(addDays(end, 1), -months)
  while (endDate(s, months) > end) s = addDays(s, -1)
  return s
}

// Deterministic "random" so every demo looks the same
let seed = 7
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

const NAMES = [
  "Aarav Patel", "Ananya Gupta", "Kabir Mehta", "Diya Nair", "Arjun Iyer", "Meera Kapoor", "Ishaan Reddy", "Priya Menon",
  "Siddharth Rao", "Kavya Joshi", "Nikhil Verma", "Sneha Kulkarni", "Rahul Singh", "Tanvi Bhat", "Farhan Khan", "Zoya Fernandes",
  "Yash Chopra", "Aditi Das", "Karan Malhotra", "Riya Pillai", "Dev Sharma", "Pooja Iyer", "Gurpreet Singh", "Nisha Rao",
  "Joseph Thomas", "Lakshmi Menon",
]

async function main() {
  const OWNER = "+916395853998"
  const owner = await signIn(OWNER)
  await http("POST", `${API}/auth/complete`, {}, owner)
  const gym = await http("POST", `${API}/gyms`, {
    name: "Alpha Fitness Club",
    ownerName: "Karan",
    contactPhone: "6395853998",
    address: "Lalpur, Nayak RTO Road, near Shivalik International School, Haldwani",
  }, owner)
  const today = gym.today

  const plans = await http("GET", `${API}/plans`, null, owner)
  const P = Object.fromEntries(plans.map((p) => [p.name, p]))
  const months = { Monthly: 1, Quarterly: 3, "Half-Yearly": 6, Yearly: 12 }

  /** Creates a member whose CURRENT period ends `daysLeft` days from today (negative = expired), with optional history. */
  async function member(name, phone, planName, daysLeft, { history = 0, upcomingIn, optIn = true } = {}) {
    const m = months[planName]
    const curStart = upcomingIn !== undefined ? addDays(today, upcomingIn) : startEndingOn(addDays(today, daysLeft), m)
    const periods = []
    let end = addDays(curStart, -1)
    for (let h = 0; h < history; h++) {
      const prevPlan = ["Monthly", "Quarterly", "Monthly"][h % 3]
      const s = startEndingOn(end, months[prevPlan])
      periods.unshift({ planId: P[prevPlan].id, startDate: s })
      end = addDays(s, -1)
    }
    periods.push({ planId: P[planName].id, startDate: curStart })
    const [first, ...rest] = periods
    const created = await http("POST", `${API}/members`, { name, phone, whatsappOptIn: optIn, membership: first }, owner)
    for (const p of rest) await http("POST", `${API}/members/${created.id}/memberships`, { ...p, confirmed: true }, owner)
    return created
  }

  // The demo member — log in as +91 98111 11111
  await member("Rohan Sharma", "9811111111", "Quarterly", 47, { history: 2 })

  const planNames = ["Monthly", "Monthly", "Quarterly", "Quarterly", "Half-Yearly", "Yearly"]
  let n = 0
  for (const name of NAMES) {
    n++
    const phone = `98100${String(10000 + n * 37).slice(-5)}`
    const r = rand()
    const planName = planNames[Math.floor(rand() * planNames.length)]
    const len = months[planName] * 30
    if (n === 25 || n === 26) { await http("POST", `${API}/members`, { name, phone, whatsappOptIn: true }, owner); continue } // just joined, no plan yet
    if (r < 0.16) await member(name, phone, planName, -Math.floor(2 + rand() * 40), { history: rand() < 0.5 ? 1 : 0 })          // expired
    else if (r < 0.36) await member(name, phone, planName, Math.floor(rand() * 7), { history: rand() < 0.6 ? 1 : 0 })              // expiring this week
    else if (r < 0.42) await member(name, phone, planName, 0, { upcomingIn: 1 + Math.floor(rand() * 5) })                            // starts soon
    else await member(name, phone, planName, 8 + Math.floor(rand() * (len - 10)), { history: Math.floor(rand() * 3), optIn: rand() < 0.85 }) // active
  }

  // Payments: a few cash / UPI entries the owner recorded, plus screenshots waiting for review.
  const { readFile } = await import("node:fs/promises")
  const proof = `data:image/jpeg;base64,${(await readFile(new URL("./sample-proof.jpg", import.meta.url))).toString("base64")}`
  const all = (await http("GET", `${API}/members?limit=100`, null, owner)).items.filter((m) => m.current && m.status !== "Deactivated")
  for (const [i, m] of all.slice(0, 12).entries()) {
    const paidAt = m.current.startDate <= today ? m.current.startDate : today
    await http("POST", `${API}/payments`, { memberId: m.id, amount: m.current.fee, method: i % 3 === 0 ? "UPI" : "Cash", reference: i % 3 === 0 ? `4${String(31000000000 + i * 7919)}` : null, paidAt: paidAt < addDays(today, -300) ? today : paidAt }, owner)
  }
  // The demo member (Rohan) sends a UPI screenshot from their own login
  const rohan = await signIn("+919811111111")
  await http("POST", `${API}/auth/complete`, {}, rohan)
  await http("POST", `${API}/me/payments`, { amount: 2500, reference: "412398765432", paidAt: today, planId: P.Quarterly.id, proof }, rohan)
  const other = all.find((m) => m.membershipStatus === "Expired") ?? all[all.length - 1]
  if (other) {
    const tok = await signIn(other.phone)
    await http("POST", `${API}/auth/complete`, {}, tok)
    await http("POST", `${API}/me/payments`, { amount: P.Monthly.fee, paidAt: addDays(today, -1), planId: P.Monthly.id, proof }, tok)
  }

  // A deactivated member (history kept)
  const list = await http("GET", `${API}/members?search=Lakshmi`, null, owner)
  if (list.items[0]) await http("PATCH", `${API}/members/${list.items[0].id}/status`, { status: "Deactivated" }, owner)

  const summary = await http("GET", `${API}/dashboard/summary`, null, owner)
  console.log(`Seeded "${gym.name}": ${summary.totalMembers} members · ${summary.activeMemberships} active · ${summary.expiringSoon} expiring · ${summary.expired} expired`)
}

main().catch((e) => { console.error("Seed failed:", e.message); process.exit(1) })
