import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import {
  EVENT_META,
  OWNER,
  seedAudit,
  seedLogs,
  seedMembers,
  seedMemberships,
  seedPayments,
  seedPlans,
  seedPrefs,
} from "@/data/seed"
import type {
  AuditLog,
  Member,
  MemberPaymentStatus,
  Membership,
  MembershipStatus,
  NotificationEvent,
  NotificationLog,
  NotificationPref,
  Payment,
  PaymentMethod,
  Plan,
} from "@/data/types"
import { computeEndDate, membershipStatus, todayISO } from "./dates"

/**
 * Front-end demo store. It mirrors the business rules the NestJS API must enforce server-side
 * (PRD §4 & §8): snapshots on memberships, idempotent approvals, rejection reasons, no silent renewals.
 * Swap these functions for API calls when the backend exists.
 */

interface State {
  plans: Plan[]
  members: Member[]
  memberships: Membership[]
  payments: Payment[]
  logs: NotificationLog[]
  prefs: NotificationPref[]
  audit: AuditLog[]
  expiringWindow: number
}

export interface MemberRow {
  member: Member
  current?: Membership
  next?: Membership
  membershipStatus: MembershipStatus | "None"
  paymentStatus: MemberPaymentStatus
  daysLeft?: number
  lastPayment?: Payment
}

export interface RenewalInput {
  planId: string
  startDate: string
  customDays?: number
}

const uid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 9)}`
const now = () => new Date().toISOString()

function deriveRow(member: Member, ms: Membership[], ps: Payment[], today: string): MemberRow {
  const mine = ms.filter((m) => m.memberId === member.id).sort((a, b) => a.startDate.localeCompare(b.startDate))
  const active = mine.find((m) => membershipStatus(m, today) === "Active")
  const upcoming = mine.filter((m) => membershipStatus(m, today) === "Upcoming")
  const current = active ?? upcoming[0] ?? mine[mine.length - 1]
  const next = active ? upcoming[0] : undefined

  const myPays = ps.filter((p) => p.memberId === member.id).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
  const latestApproved = myPays.find((p) => p.status === "Approved")
  let paymentStatus: MemberPaymentStatus = "Unpaid"
  if (myPays.some((p) => p.status === "Pending")) paymentStatus = "Pending"
  else if (myPays[0]?.status === "Rejected") paymentStatus = "Rejected"
  else if (
    current &&
    myPays.some((p) => p.status === "Approved" && (p.membershipId === current.id || p.paidAt >= current.startDate))
  )
    paymentStatus = "Paid"

  const st = current ? membershipStatus(current, today) : "None"
  const daysLeft = current ? Math.round((Date.parse(current.endDate) - Date.parse(today)) / 86400000) : undefined
  return { member, current, next, membershipStatus: st, paymentStatus, daysLeft, lastPayment: latestApproved }
}

function useStoreValue() {
  const [s, setS] = useState<State>({
    plans: seedPlans,
    members: seedMembers,
    memberships: seedMemberships,
    payments: seedPayments,
    logs: seedLogs,
    prefs: seedPrefs,
    audit: seedAudit,
    expiringWindow: 7,
  })
  const today = todayISO()

  const rows = useMemo(
    () => s.members.map((m) => deriveRow(m, s.memberships, s.payments, today)),
    [s.members, s.memberships, s.payments, today],
  )

  const audit = (actor: string, action: string, entity: string, entityId: string, detail?: string): AuditLog => ({
    id: uid("a"), actor, action, entity, entityId, at: now(), detail,
  })

  /** Queue a WhatsApp message only if the event is enabled and the member opted in (PRD §5). */
  const notify = (st: State, event: NotificationEvent, member: Member | undefined, key: string): NotificationLog[] => {
    const pref = st.prefs.find((p) => p.event === event)
    if (!pref?.enabled) return []
    const toOwner = EVENT_META[event].recipient === "Owner"
    if (!toOwner && !member?.whatsappOptIn) return []
    if (st.logs.some((l) => l.idempotencyKey === key)) return [] // dedupe
    return [{
      id: uid("n"), memberId: member?.id, recipient: toOwner ? "Owner" : member!.phone, event, status: "Queued",
      sentAt: now(), idempotencyKey: key,
    }]
  }

  const buildRenewal = (st: State, memberId: string, r: RenewalInput, prevId?: string): Membership => {
    const plan = st.plans.find((p) => p.id === r.planId)!
    const end = r.customDays
      ? computeEndDate(r.startDate, r.customDays, "days")
      : computeEndDate(r.startDate, plan.durationValue, plan.durationUnit)
    return {
      id: uid("ms"), memberId, planId: plan.id, planNameSnapshot: r.customDays ? `${plan.name} (custom ${r.customDays}d)` : plan.name,
      feeSnapshot: plan.fee, startDate: r.startDate, endDate: end, createdBy: OWNER, renewedFromId: prevId,
    }
  }

  const addMember = useCallback(
    (input: { name: string; phone: string; email?: string; planId?: string; startDate?: string; optIn: boolean }) => {
      if (s.members.some((m) => m.phone === input.phone))
        return { ok: false as const, error: "A member with this mobile number already exists in your gym." }
      const id = uid("m")
      setS((st) => {
        const member: Member = {
          id, name: input.name.trim(), phone: input.phone, email: input.email || undefined, joinedAt: input.startDate ?? today,
          status: "Invited", whatsappOptIn: input.optIn, consentAt: input.optIn ? now() : undefined,
        }
        const ms = input.planId ? [buildRenewal(st, id, { planId: input.planId, startDate: input.startDate ?? today })] : []
        return {
          ...st,
          members: [member, ...st.members],
          memberships: [...st.memberships, ...ms],
          logs: [...notify(st, "member_invited", member, `${id}:member_invited`), ...st.logs],
          audit: [audit(OWNER, "Member added", "member", id, member.name), ...st.audit],
        }
      })
      return { ok: true as const, id }
    },
    [s.members, today],
  )

  const updateMember = useCallback((id: string, patch: Partial<Pick<Member, "name" | "email" | "notes" | "whatsappOptIn">>) => {
    setS((st) => ({
      ...st,
      members: st.members.map((m) => (m.id === id ? { ...m, ...patch, consentAt: patch.whatsappOptIn && !m.whatsappOptIn ? now() : m.consentAt } : m)),
      audit: [audit(OWNER, "Member updated", "member", id, Object.keys(patch).join(", ")), ...st.audit],
    }))
  }, [])

  const setMemberStatus = useCallback((id: string, status: Member["status"]) => {
    setS((st) => ({
      ...st,
      members: st.members.map((m) => (m.id === id ? { ...m, status } : m)),
      audit: [audit(OWNER, status === "Deactivated" ? "Member deactivated" : "Member reactivated", "member", id, "History preserved"), ...st.audit],
    }))
  }, [])

  const renew = useCallback((memberId: string, r: RenewalInput) => {
    setS((st) => {
      const prev = st.memberships.filter((m) => m.memberId === memberId).sort((a, b) => b.endDate.localeCompare(a.endDate))[0]
      const ms = buildRenewal(st, memberId, r, prev?.id)
      return {
        ...st,
        memberships: [...st.memberships, ms],
        audit: [audit(OWNER, "Membership renewed", "membership", ms.id, `${ms.planNameSnapshot}: ${ms.startDate} → ${ms.endDate}`), ...st.audit],
      }
    })
  }, [])

  /** Idempotent: approving an already-reviewed payment is a no-op. */
  const approvePayment = useCallback((paymentId: string, renewal?: RenewalInput) => {
    setS((st) => {
      const p = st.payments.find((x) => x.id === paymentId)
      if (!p || p.status !== "Pending") return st
      const member = st.members.find((m) => m.id === p.memberId)
      const prev = st.memberships.filter((m) => m.memberId === p.memberId).sort((a, b) => b.endDate.localeCompare(a.endDate))[0]
      const ms = renewal ? buildRenewal(st, p.memberId, renewal, prev?.id) : undefined
      return {
        ...st,
        payments: st.payments.map((x) =>
          x.id === paymentId ? { ...x, status: "Approved", reviewedBy: OWNER, reviewedAt: now(), membershipId: ms?.id ?? x.membershipId } : x,
        ),
        memberships: ms ? [...st.memberships, ms] : st.memberships,
        logs: [...notify(st, "payment_approved", member, `${paymentId}:payment_approved`), ...st.logs],
        audit: [
          audit(OWNER, "Payment approved", "payment", paymentId, ms ? `Renewal ${ms.startDate} → ${ms.endDate}` : "No membership change"),
          ...st.audit,
        ],
      }
    })
  }, [])

  const rejectPayment = useCallback((paymentId: string, reason: string) => {
    if (!reason.trim()) return false
    setS((st) => {
      const p = st.payments.find((x) => x.id === paymentId)
      if (!p || p.status !== "Pending") return st
      const member = st.members.find((m) => m.id === p.memberId)
      return {
        ...st,
        payments: st.payments.map((x) => (x.id === paymentId ? { ...x, status: "Rejected", reviewedBy: OWNER, reviewedAt: now(), rejectionReason: reason.trim() } : x)),
        logs: [...notify(st, "payment_rejected", member, `${paymentId}:payment_rejected`), ...st.logs],
        audit: [audit(OWNER, "Payment rejected", "payment", paymentId, reason.trim()), ...st.audit],
      }
    })
    return true
  }, [])

  const recordCashPayment = useCallback(
    (input: { memberId: string; amount: number; method: PaymentMethod; paidAt: string; reference?: string; renewal?: RenewalInput }) => {
      setS((st) => {
        const prev = st.memberships.filter((m) => m.memberId === input.memberId).sort((a, b) => b.endDate.localeCompare(a.endDate))[0]
        const ms = input.renewal ? buildRenewal(st, input.memberId, input.renewal, prev?.id) : undefined
        const id = uid("p")
        const pay: Payment = {
          id, memberId: input.memberId, membershipId: ms?.id, amount: input.amount, method: input.method, reference: input.reference,
          paidAt: input.paidAt, submittedAt: now(), status: "Approved", source: "owner", hasProof: false, reviewedBy: OWNER, reviewedAt: now(),
        }
        return {
          ...st,
          payments: [pay, ...st.payments],
          memberships: ms ? [...st.memberships, ms] : st.memberships,
          audit: [audit(OWNER, "Payment recorded & approved by owner", "payment", id, `${input.method} ₹${input.amount}`), ...st.audit],
        }
      })
    },
    [],
  )

  const submitPayment = useCallback(
    (input: { memberId: string; amount: number; method: PaymentMethod; paidAt: string; reference?: string; hasProof: boolean }) => {
      const id = uid("p")
      setS((st) => {
        const member = st.members.find((m) => m.id === input.memberId)
        const pay: Payment = { id, ...input, submittedAt: now(), status: "Pending", source: "member" }
        return {
          ...st,
          payments: [pay, ...st.payments],
          logs: [...notify(st, "payment_submitted", member, `${id}:payment_submitted`), ...st.logs],
          audit: [audit(member?.name ?? "Member", "Payment submitted", "payment", id, `${input.method} ₹${input.amount}`), ...st.audit],
        }
      })
      return id
    },
    [],
  )

  const upsertPlan = useCallback((plan: Omit<Plan, "id"> & { id?: string }) => {
    setS((st) => {
      const exists = plan.id && st.plans.some((p) => p.id === plan.id)
      const id = plan.id ?? uid("pl")
      return {
        ...st,
        plans: exists ? st.plans.map((p) => (p.id === plan.id ? { ...p, ...plan, id } : p)) : [...st.plans, { ...plan, id }],
        audit: [audit(OWNER, exists ? "Plan edited" : "Plan created", "plan", id, `${plan.name} · ₹${plan.fee} — existing memberships unchanged`), ...st.audit],
      }
    })
  }, [])

  const togglePlan = useCallback((id: string) => {
    setS((st) => ({
      ...st,
      plans: st.plans.map((p) => (p.id === id ? { ...p, active: !p.active } : p)),
      audit: [audit(OWNER, "Plan status changed", "plan", id), ...st.audit],
    }))
  }, [])

  const togglePref = useCallback((event: NotificationEvent) => {
    setS((st) => ({ ...st, prefs: st.prefs.map((p) => (p.event === event ? { ...p, enabled: !p.enabled } : p)) }))
  }, [])

  /** Retry re-sends using the same idempotency key, so the member never gets a duplicate. */
  const retryLog = useCallback((id: string) => {
    setS((st) => ({
      ...st,
      logs: st.logs.map((l) =>
        l.id === id && l.status === "Failed" && l.retryable
          ? { ...l, status: "Sent", error: undefined, retryable: undefined, sentAt: now(), providerMessageId: l.providerMessageId ?? `wamid.${uid("R")}` }
          : l,
      ),
    }))
  }, [])

  const setExpiringWindow = useCallback((n: number) => setS((st) => ({ ...st, expiringWindow: n })), [])

  return {
    ...s,
    today,
    rows,
    addMember,
    updateMember,
    setMemberStatus,
    renew,
    approvePayment,
    rejectPayment,
    recordCashPayment,
    submitPayment,
    upsertPlan,
    togglePlan,
    togglePref,
    retryLog,
    setExpiringWindow,
  }
}

export type Store = ReturnType<typeof useStoreValue>
const StoreCtx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const value = useStoreValue()
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>
}

export function useStore() {
  const ctx = useContext(StoreCtx)
  if (!ctx) throw new Error("useStore must be used inside StoreProvider")
  return ctx
}
