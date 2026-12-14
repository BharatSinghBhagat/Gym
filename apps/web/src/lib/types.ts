// Response shapes of the NestJS API (apps/api). Keep in sync with the services there / Swagger at /api/docs.

export type Role = "owner" | "member"
export type MemberAccountStatus = "Invited" | "Active" | "Deactivated"
export type MsStatus = "Active" | "Upcoming" | "Expired"

export interface Me {
  user: { id: string; name: string | null; phone: string | null; email: string | null; emailVerified: boolean } | null
  gyms: { id: string; name: string; role: Role; status: string }[]
  /** True only for an approved owner email before the gym exists → show gym setup. */
  canCreateGym?: boolean
}

export interface Gym {
  id: string
  name: string
  timezone: string
  currency: string
  contactPhone: string | null
  address: string | null
  status: string
  today: string
  role?: Role
}

export interface Plan {
  id: string
  name: string
  durationValue: number
  durationUnit: "days" | "months"
  fee: number
  description: string | null
  active: boolean
  activeMemberships: number
}

export interface MembershipPeriod {
  id: string
  planId: string
  planName: string
  fee: number
  durationValue: number
  durationUnit: "days" | "months"
  startDate: string
  endDate: string
  status: MsStatus
  renewedFromId: string | null
  createdAt: string
}

export interface MemberListItem {
  id: string
  name: string
  phone: string
  email: string | null
  joinedAt: string
  status: MemberAccountStatus
  whatsappOptIn: boolean
  linked: boolean
  current: { id: string; planId: string; planName: string; fee: number; startDate: string; endDate: string } | null
  next: { planName: string; startDate: string; endDate: string } | null
  membershipStatus: MsStatus | "None"
  daysLeft: number | null
  /** Pending: a submission awaits review · Paid: current period has an approved payment · Unpaid: it has none */
  paymentStatus: "Paid" | "Pending" | "Unpaid" | "Rejected" | null
}

export interface MemberList {
  today: string
  page: number
  limit: number
  total: number
  items: MemberListItem[]
}

export interface MemberDetail {
  today: string
  id: string
  name: string
  phone: string
  email: string | null
  notes: string | null
  joinedAt: string
  status: MemberAccountStatus
  whatsappOptIn: boolean
  consentAt: string | null
  consentSource: string | null
  linked: boolean
  /** Set while an unused invite code exists (the code itself is never sent back). */
  inviteExpiresAt: string | null
  memberships: MembershipPeriod[]
  /** Only in the "add member" response: the one-time code to share. */
  invite?: Invite | null
}

export interface Invite { code: string; expiresAt: string }

export interface DashboardSummary {
  today: string
  window: number
  totalMembers: number
  deactivated: number
  invited: number
  activeMemberships: number
  expiringSoon: number
  expired: number
  upcoming: number
  planMix: { name: string; count: number }[]
  expiringList: (MembershipPeriod & { memberId: string; memberName: string })[]
  revenue: Revenue
}

export interface Revenue {
  today: number
  thisMonth: number
  lastMonth: number
  pendingCount: number
  pendingAmount: number
  monthly: { month: string; amount: number }[]
}

export type PayMethod = "Cash" | "UPI" | "Card" | "Other"
export type PayStatus = "Pending" | "Approved" | "Rejected"

export interface PaymentItem {
  id: string
  memberId: string
  memberName: string
  memberPhone?: string
  amount: number
  method: PayMethod
  reference: string | null
  paidAt: string
  note: string | null
  source: "member" | "owner"
  status: PayStatus
  planId: string | null
  planName: string | null
  membershipId: string | null
  hasProof: boolean
  submittedAt: string
  reviewedAt: string | null
  reviewedBy?: string | null
  rejectionReason: string | null
}

export interface PaymentList {
  today: string
  page: number
  limit: number
  total: number
  counts: { all: number; Pending: number; Approved: number; Rejected: number }
  items: PaymentItem[]
}

export interface PaymentDetail extends PaymentItem {
  today: string
  memberStatus: MemberAccountStatus
  current: MembershipPeriod | null
  latest: MembershipPeriod | null
  suggestedStart: string
}

export interface MyMembership {
  gym: { name: string; contactPhone: string | null }
  member: Omit<MemberDetail, "memberships">
  current: MembershipPeriod | null
  next: MembershipPeriod | null
  memberships: MembershipPeriod[]
}
