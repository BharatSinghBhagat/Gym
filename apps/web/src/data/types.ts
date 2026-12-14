// Domain types mirror the PRD data model (section 7). Dates are gym-local "yyyy-MM-dd" strings;
// timestamps are ISO strings. In production these come from the NestJS/Postgres API.

export type DurationUnit = "days" | "months"

export interface Plan {
  id: string
  name: string
  durationValue: number
  durationUnit: DurationUnit
  fee: number
  description?: string
  active: boolean
}

export type AccountStatus = "Invited" | "Active" | "Deactivated"

export interface Member {
  id: string
  name: string
  phone: string // 10-digit Indian mobile
  email?: string
  joinedAt: string
  status: AccountStatus
  notes?: string
  whatsappOptIn: boolean
  consentAt?: string
}

export type MembershipStatus = "Upcoming" | "Active" | "Expired"

export interface Membership {
  id: string
  memberId: string
  planId: string
  planNameSnapshot: string
  feeSnapshot: number
  startDate: string
  endDate: string // inclusive
  createdBy: string
  renewedFromId?: string
}

export type PaymentMethod = "Cash" | "UPI · GPay" | "UPI · PhonePe" | "UPI · Other" | "Other"
export type PaymentReviewStatus = "Pending" | "Approved" | "Rejected"
export type MemberPaymentStatus = "Paid" | "Pending" | "Unpaid" | "Rejected"

export interface Payment {
  id: string
  memberId: string
  membershipId?: string
  amount: number
  method: PaymentMethod
  reference?: string
  paidAt: string
  submittedAt: string
  status: PaymentReviewStatus
  source: "member" | "owner"
  hasProof: boolean
  reviewedBy?: string
  reviewedAt?: string
  rejectionReason?: string
}

export type NotificationEvent =
  | "member_invited"
  | "expiry_7d"
  | "expiry_3d"
  | "expiry_1d"
  | "expired"
  | "payment_submitted"
  | "payment_approved"
  | "payment_rejected"

export type MessageStatus = "Queued" | "Sent" | "Delivered" | "Read" | "Failed"

export interface NotificationLog {
  id: string
  memberId?: string
  recipient: string
  event: NotificationEvent
  status: MessageStatus
  providerMessageId?: string
  error?: string
  retryable?: boolean
  sentAt: string
  idempotencyKey: string
}

export interface NotificationPref {
  event: NotificationEvent
  enabled: boolean
  template: string
}

export interface AuditLog {
  id: string
  actor: string
  action: string
  entity: string
  entityId: string
  at: string
  detail?: string
}
