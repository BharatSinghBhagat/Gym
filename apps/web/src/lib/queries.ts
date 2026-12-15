import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api, apiBlob, qs } from "./api"
import type { DashboardSummary, Gym, MemberDetail, MemberList, MembershipPeriod, MyMembership, PayMethod, PaymentDetail, PaymentItem, PaymentList, Plan, Invite, Me } from "./types"

export const keys = {
  gym: ["gym"] as const,
  plans: ["plans"] as const,
  members: (p: object) => ["members", p] as const,
  member: (id: string) => ["member", id] as const,
  dashboard: (w: number) => ["dashboard", w] as const,
  myMembership: ["my-membership"] as const,
  payments: (p: object) => ["payments", p] as const,
  payment: (id: string) => ["payment", id] as const,
  myPayments: ["my-payments"] as const,
}

/* ───────── Queries ───────── */
export const useGym = (enabled = true) => useQuery({ queryKey: keys.gym, queryFn: () => api<Gym>("/gyms/current"), enabled })
export const usePlans = () => useQuery({ queryKey: keys.plans, queryFn: () => api<Plan[]>("/plans") })

export interface MemberQuery {
  search?: string
  membershipStatus?: string
  planId?: string
  expiry?: string
  joined?: string
  status?: string
  sort?: string
  page?: number
  limit?: number
}
export const useMembers = (p: MemberQuery) =>
  useQuery({ queryKey: keys.members(p), queryFn: () => api<MemberList>(`/members${qs({ ...p })}`), placeholderData: keepPreviousData })
export const useMember = (id?: string) => useQuery({ queryKey: keys.member(id ?? ""), queryFn: () => api<MemberDetail>(`/members/${id}`), enabled: !!id })
export const useDashboard = (window = 7) => useQuery({ queryKey: keys.dashboard(window), queryFn: () => api<DashboardSummary>(`/dashboard/summary${qs({ window })}`) })
export const useMyMembership = () => useQuery({ queryKey: keys.myMembership, queryFn: () => api<MyMembership>("/me/membership") })

export interface PaymentQuery { search?: string; status?: string; method?: string; range?: string; memberId?: string; sort?: string; page?: number; limit?: number }
export const usePayments = (p: PaymentQuery, enabled = true) =>
  useQuery({ queryKey: keys.payments(p), queryFn: () => api<PaymentList>(`/payments${qs({ ...p })}`), placeholderData: keepPreviousData, enabled })
export const usePayment = (id?: string) => useQuery({ queryKey: keys.payment(id ?? ""), queryFn: () => api<PaymentDetail>(`/payments/${id}`), enabled: !!id })
export const useMyPayments = () => useQuery({ queryKey: keys.myPayments, queryFn: () => api<PaymentItem[]>("/me/payments") })

/** Screenshot as an object URL (the API needs the bearer token, so a plain <img src> can't load it). */
export const useProof = (path?: string) =>
  useQuery({
    queryKey: ["proof", path],
    queryFn: async () => URL.createObjectURL(await apiBlob(path!)),
    enabled: !!path,
    staleTime: Infinity,
    gcTime: 60_000,
  })

/* ───────── Mutations ───────── */
function useInvalidate() {
  const qc = useQueryClient()
  return (...prefixes: string[]) => Promise.all(prefixes.map((p) => qc.invalidateQueries({ queryKey: [p] })))
}

export interface MembershipInput { planId: string; startDate: string; customDays?: number }

export function useCreateGym() {
  return useMutation({
    mutationFn: (b: { name: string; contactPhone?: string; address?: string; ownerName?: string; seedDefaultPlans?: boolean }) => api<Gym>("/gyms", { method: "POST", json: b }),
  })
}
export function useUpdateGym() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (b: Partial<Pick<Gym, "name" | "address" | "timezone">> & { contactPhone?: string }) => api<Gym>("/gyms/current", { method: "PATCH", json: b }),
    onSuccess: () => inv("gym"),
  })
}

export function useCreateMember() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (b: { name: string; phone: string; email?: string | null; notes?: string | null; whatsappOptIn: boolean; membership?: MembershipInput }) =>
      api<MemberDetail>("/members", { method: "POST", json: b }),
    onSuccess: () => inv("members", "dashboard", "plans"),
  })
}
export function useUpdateMember() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...b }: { id: string; name?: string; phone?: string; email?: string | null; notes?: string | null; whatsappOptIn?: boolean }) =>
      api(`/members/${id}`, { method: "PATCH", json: b }),
    onSuccess: () => inv("members", "member"),
  })
}
export function useSetMemberStatus() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: "Active" | "Deactivated" }) => api(`/members/${id}/status`, { method: "PATCH", json: { status } }),
    onSuccess: () => inv("members", "member", "dashboard"),
  })
}
export function useRenew() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ memberId, ...b }: MembershipInput & { memberId: string }) =>
      api<MembershipPeriod>(`/members/${memberId}/memberships`, { method: "POST", json: { ...b, confirmed: true } }),
    onSuccess: () => inv("members", "member", "dashboard", "plans"),
  })
}

export type PlanInput = { name: string; durationValue: number; durationUnit: "days" | "months"; fee: number; description?: string | null }
export function useSavePlan() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, ...b }: PlanInput & { id?: string }) => (id ? api<Plan>(`/plans/${id}`, { method: "PATCH", json: b }) : api<Plan>("/plans", { method: "POST", json: b })),
    onSuccess: () => inv("plans"),
  })
}
export function useSetPlanStatus() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, active }: { id: string; active: boolean }) => api<Plan>(`/plans/${id}/status`, { method: "PATCH", json: { active } }),
    onSuccess: () => inv("plans"),
  })
}

export function useUpdateProfile() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (b: { name?: string; email?: string | null; whatsappOptIn?: boolean }) => api("/me/profile", { method: "PATCH", json: b }),
    onSuccess: () => inv("my-membership"),
  })
}

/* ───────── Payments ───────── */
const PAY_KEYS = ["payments", "payment", "members", "member", "dashboard", "plans", "my-payments", "my-membership"]
export type RenewalBody = MembershipInput & { confirmed: true }

export function useRecordPayment() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (b: { memberId: string; amount: number; method: PayMethod; reference?: string | null; paidAt: string; note?: string | null; renewal?: RenewalBody }) =>
      api<PaymentDetail>("/payments", { method: "POST", json: b }),
    onSuccess: () => inv(...PAY_KEYS),
  })
}
export function useApprovePayment() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, renewal }: { id: string; renewal?: RenewalBody }) => api<PaymentDetail>(`/payments/${id}/approve`, { method: "POST", json: { renewal } }),
    onSuccess: () => inv(...PAY_KEYS),
  })
}
export function useRejectPayment() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api<PaymentDetail>(`/payments/${id}/reject`, { method: "POST", json: { reason } }),
    onSuccess: () => inv(...PAY_KEYS),
  })
}
export function useSubmitPayment() {
  const inv = useInvalidate()
  return useMutation({
    mutationFn: (b: { amount: number; method?: "UPI" | "Other"; reference?: string | null; paidAt: string; planId?: string | null; note?: string | null; proof: string }) =>
      api<PaymentItem>("/me/payments", { method: "POST", json: b }),
    onSuccess: () => inv("my-payments"),
  })
}

/* ───────── Invites (Google sign-in) ───────── */
export function useIssueInvite() {
  const inv = useInvalidate()
  return useMutation({ mutationFn: (memberId: string) => api<Invite>(`/members/${memberId}/invite`, { method: "POST" }), onSuccess: () => inv("member") })
}
export function useResetLogin() {
  const inv = useInvalidate()
  return useMutation({ mutationFn: (memberId: string) => api<Invite>(`/members/${memberId}/reset-login`, { method: "POST" }), onSuccess: () => inv("members", "member") })
}
export function useClaimInvite() {
  return useMutation({ mutationFn: (code: string) => api<{ gym: { id: string; name: string }; memberName: string; me: Me }>("/auth/claim-invite", { method: "POST", json: { code } }) })
}
