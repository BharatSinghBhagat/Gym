import { computeEndDate, shiftDays, todayISO } from "@/lib/dates"
import type {
  AuditLog,
  Member,
  Membership,
  NotificationEvent,
  NotificationLog,
  NotificationPref,
  Payment,
  PaymentMethod,
  Plan,
} from "./types"

// Deterministic PRNG so the demo looks the same on every load.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(42)
const pick = <T,>(arr: readonly T[]) => arr[Math.floor(rand() * arr.length)]
const between = (a: number, b: number) => Math.floor(rand() * (b - a + 1)) + a

export const OWNER = "Vikram Rao (Owner)"

export const seedPlans: Plan[] = [
  { id: "pl_monthly", name: "Monthly", durationValue: 1, durationUnit: "months", fee: 1000, description: "Full gym floor access, locker, 1 assessment.", active: true },
  { id: "pl_quarterly", name: "Quarterly", durationValue: 3, durationUnit: "months", fee: 2500, description: "Everything in Monthly + group classes + diet consult.", active: true },
  { id: "pl_half", name: "Half-Yearly", durationValue: 6, durationUnit: "months", fee: 5000, description: "Quarterly perks + 2 PT sessions + body composition scans.", active: true },
  { id: "pl_yearly", name: "Yearly", durationValue: 12, durationUnit: "months", fee: 10000, description: "Best value. All access, 6 PT sessions, guest passes.", active: true },
  { id: "pl_student", name: "Student Monthly", durationValue: 1, durationUnit: "months", fee: 800, description: "Valid college ID required. Off-peak hours only.", active: false },
]

const FIRST = ["Aarav", "Vivaan", "Aditya", "Arjun", "Rohan", "Kabir", "Ishaan", "Reyansh", "Siddharth", "Rahul", "Karan", "Nikhil", "Pranav", "Dev", "Yash", "Ananya", "Diya", "Isha", "Kavya", "Meera", "Priya", "Riya", "Saanvi", "Sneha", "Tanvi", "Neha", "Pooja", "Aditi", "Shreya", "Nisha", "Farhan", "Imran", "Zoya", "Sana", "Gurpreet", "Harleen", "Joseph", "Maria", "Suresh", "Lakshmi"]
const LAST = ["Sharma", "Verma", "Iyer", "Reddy", "Nair", "Gupta", "Mehta", "Kapoor", "Singh", "Rao", "Menon", "Joshi", "Patel", "Das", "Khan", "Fernandes", "Kulkarni", "Bhat", "Chopra", "Pillai"]
const METHODS: PaymentMethod[] = ["UPI · GPay", "UPI · GPay", "UPI · PhonePe", "UPI · PhonePe", "Cash", "Cash", "UPI · Other"]
const upiRef = () => `${between(3, 5)}${String(between(10000000, 99999999))}${between(100, 999)}`

function build() {
  const today = todayISO()
  const members: Member[] = []
  const memberships: Membership[] = []
  const payments: Payment[] = []
  const usedPhones = new Set<string>()
  const activePlans = seedPlans.filter((p) => p.active)
  let mid = 0
  let pid = 0

  for (let i = 0; i < 68; i++) {
    const name = `${FIRST[i % FIRST.length]} ${pick(LAST)}`
    let phone = ""
    do phone = `${pick(["98", "99", "97", "91", "88", "70", "63"])}${between(10000000, 99999999)}`
    while (usedPhones.has(phone))
    usedPhones.add(phone)

    const plan = rand() < 0.08 ? seedPlans[4] : pick(activePlans)
    // Choose where the CURRENT membership's end date falls relative to today.
    const r = rand()
    let endOffset: number
    if (r < 0.16) endOffset = -between(1, 50) // expired
    else if (r < 0.34) endOffset = between(0, 7) // expiring soon
    else if (r < 0.95) endOffset = between(8, plan.durationUnit === "months" ? plan.durationValue * 30 - 2 : plan.durationValue)
    else endOffset = 999 // upcoming

    let start: string
    if (endOffset === 999) start = shiftDays(today, between(1, 6))
    else {
      // walk back from the target end date to find a start date for that plan length
      const approxEnd = shiftDays(today, endOffset)
      start = approxEnd
      for (let k = 0; k < 400; k++) {
        if (computeEndDate(start, plan.durationValue, plan.durationUnit) <= approxEnd) break
        start = shiftDays(start, -1)
      }
    }
    const current: Membership = {
      id: `ms_${++mid}`,
      memberId: `m_${i + 1}`,
      planId: plan.id,
      planNameSnapshot: plan.name,
      feeSnapshot: plan.fee,
      startDate: start,
      endDate: computeEndDate(start, plan.durationValue, plan.durationUnit),
      createdBy: OWNER,
    }

    // history: 0–3 earlier back-to-back memberships (older ones were cheaper — snapshot proves it)
    const history: Membership[] = []
    let cursor = current.startDate
    for (let h = 0, n = between(0, 3); h < n; h++) {
      const hp = pick(activePlans)
      const he = shiftDays(cursor, -1)
      let hs = he
      for (let k = 0; k < 400; k++) {
        if (computeEndDate(hs, hp.durationValue, hp.durationUnit) <= he) break
        hs = shiftDays(hs, -1)
      }
      const ms: Membership = {
        id: `ms_${++mid}`,
        memberId: `m_${i + 1}`,
        planId: hp.id,
        planNameSnapshot: hp.name,
        feeSnapshot: Math.round(hp.fee * (h > 0 ? 0.9 : 1) / 50) * 50,
        startDate: hs,
        endDate: he,
        createdBy: OWNER,
      }
      history.unshift(ms)
      cursor = hs
    }
    const all = [...history, current]
    all.forEach((m, idx) => { if (idx > 0) m.renewedFromId = all[idx - 1].id })
    memberships.push(...all)

    const joinedAt = all[0].startDate
    const optIn = rand() < 0.86
    members.push({
      id: `m_${i + 1}`,
      name,
      phone,
      email: rand() < 0.6 ? `${name.toLowerCase().replace(" ", ".")}@gmail.com` : undefined,
      joinedAt,
      status: i === 7 || i === 23 ? "Deactivated" : i % 17 === 5 ? "Invited" : "Active",
      whatsappOptIn: optIn,
      consentAt: optIn ? `${joinedAt}T10:${String(between(10, 59))}:00.000Z` : undefined,
    })

    // payments for history: always approved
    for (const m of history) {
      const method = pick(METHODS)
      payments.push({
        id: `p_${++pid}`, memberId: m.memberId, membershipId: m.id, amount: m.feeSnapshot, method,
        reference: method === "Cash" ? undefined : upiRef(), paidAt: m.startDate,
        submittedAt: `${m.startDate}T0${between(6, 9)}:${between(10, 59)}:00.000Z`, status: "Approved",
        source: method === "Cash" ? "owner" : "member", hasProof: method !== "Cash" && rand() < 0.6,
        reviewedBy: OWNER, reviewedAt: `${m.startDate}T12:00:00.000Z`,
      })
    }
    // current membership payment
    const cr = rand()
    const method = pick(METHODS)
    const isUpcoming = current.startDate > today
    if (cr < 0.72 || isUpcoming) {
      const paidAt = current.startDate > today ? today : current.startDate
      payments.push({
        id: `p_${++pid}`, memberId: current.memberId, membershipId: current.id, amount: current.feeSnapshot, method,
        reference: method === "Cash" ? undefined : upiRef(), paidAt,
        submittedAt: `${paidAt}T08:${between(10, 59)}:00.000Z`, status: "Approved",
        source: method === "Cash" ? "owner" : "member", hasProof: method !== "Cash" && rand() < 0.6,
        reviewedBy: OWNER, reviewedAt: `${paidAt}T13:00:00.000Z`,
      })
    }

    // renewal submissions from members close to/after expiry → pending/rejected queue
    const daysLeft = endOffset
    if (daysLeft <= 7 && daysLeft !== 999 && rand() < 0.55) {
      const paidAt = shiftDays(today, -between(0, 3))
      const isRejected = rand() < 0.22
      const m2: PaymentMethod = pick(["UPI · GPay", "UPI · PhonePe", "UPI · Other", "Cash"] as const)
      payments.push({
        id: `p_${++pid}`, memberId: current.memberId, amount: plan.fee, method: m2,
        reference: m2 === "Cash" ? undefined : upiRef(), paidAt,
        submittedAt: `${paidAt}T${String(between(6, 21)).padStart(2, "0")}:${between(10, 59)}:00.000Z`,
        status: isRejected ? "Rejected" : "Pending", source: "member", hasProof: m2 !== "Cash" && rand() < 0.75,
        ...(isRejected ? { reviewedBy: OWNER, reviewedAt: `${today}T09:30:00.000Z`, rejectionReason: pick(["Transaction ID not found in UPI statement", "Amount does not match plan fee", "Screenshot unclear — please resubmit"]) } : {}),
      })
    }
  }

  // Make "Rohan Sharma" a predictable demo member (m_5 is Rohan)
  const demo = members.find((m) => m.id === "m_5")!
  demo.name = "Rohan Sharma"
  demo.status = "Active"
  demo.whatsappOptIn = true

  return { members, memberships, payments }
}

const built = build()
export const seedMembers = built.members
export const seedMemberships = built.memberships
export const seedPayments = built.payments
export const DEMO_MEMBER_ID = "m_5"

export const EVENT_META: Record<NotificationEvent, { label: string; recipient: "Member" | "Owner"; template: string }> = {
  member_invited: { label: "Member added / invited", recipient: "Member", template: "Hi {{name}}, welcome to {{gym}}! 💪 Sign in securely with this number to view your membership: {{link}}" },
  expiry_7d: { label: "7 days before expiry", recipient: "Member", template: "Hi {{name}}, your {{plan}} membership at {{gym}} expires on {{end_date}}. Renew early to keep your streak going!" },
  expiry_3d: { label: "3 days before expiry", recipient: "Member", template: "Reminder: {{name}}, only 3 days left on your {{plan}} plan (ends {{end_date}}). Submit your renewal payment in the app." },
  expiry_1d: { label: "1 day before expiry", recipient: "Member", template: "{{name}}, your membership ends tomorrow ({{end_date}}). Renew today to avoid interruption." },
  expired: { label: "Membership expired", recipient: "Member", template: "Hi {{name}}, your {{plan}} membership expired on {{end_date}}. We miss you! Renew anytime: {{link}}" },
  payment_submitted: { label: "Payment submitted", recipient: "Owner", template: "New payment of {{amount}} via {{method}} from {{name}} is awaiting your review." },
  payment_approved: { label: "Payment approved", recipient: "Member", template: "✅ {{name}}, your payment of {{amount}} is approved. Membership valid till {{end_date}}." },
  payment_rejected: { label: "Payment rejected", recipient: "Member", template: "{{name}}, we couldn't verify your payment of {{amount}}. Reason: {{reason}}. Please resubmit or contact the front desk." },
}

export const seedPrefs: NotificationPref[] = (Object.keys(EVENT_META) as NotificationEvent[]).map((event) => ({
  event,
  enabled: true,
  template: `forge_${event}_v1`,
}))

function buildLogs(): NotificationLog[] {
  const today = todayISO()
  const logs: NotificationLog[] = []
  const events: NotificationEvent[] = ["expiry_7d", "expiry_3d", "expiry_1d", "expired", "payment_approved", "member_invited", "payment_rejected"]
  const statuses = ["Read", "Read", "Delivered", "Delivered", "Delivered", "Sent", "Failed", "Queued"] as const
  const opted = seedMembers.filter((m) => m.whatsappOptIn)
  for (let i = 0; i < 46; i++) {
    const m = opted[i % opted.length]
    const event = events[i % events.length]
    const status = statuses[Math.floor(rand() * statuses.length)]
    const day = shiftDays(today, -Math.floor(i / 4))
    const transient = rand() < 0.5
    logs.push({
      id: `n_${i + 1}`,
      memberId: m.id,
      recipient: m.phone,
      event,
      status,
      providerMessageId: status === "Queued" ? undefined : `wamid.HBgM${Math.floor(rand() * 1e12).toString(36).toUpperCase()}`,
      error: status === "Failed" ? (transient ? "130429 · Rate limit hit — will retry with backoff" : "131026 · Receiver is incapable of receiving this message") : undefined,
      retryable: status === "Failed" ? transient : undefined,
      sentAt: `${day}T${String(6 + (i % 14)).padStart(2, "0")}:${String((i * 7) % 60).padStart(2, "0")}:00.000Z`,
      idempotencyKey: `${m.id}:${event}:${day}`,
    })
  }
  return logs
}
export const seedLogs = buildLogs()

export const seedAudit: AuditLog[] = [
  { id: "a_1", actor: OWNER, action: "Plan deactivated", entity: "plan", entityId: "pl_student", at: `${shiftDays(todayISO(), -12)}T10:12:00.000Z`, detail: "Student Monthly — existing memberships keep their snapshot terms" },
]
