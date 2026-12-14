import { sql } from 'drizzle-orm';
import {
  boolean,
  bytea,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/*
 * PRD §7 data model — M1: gyms, users, gym_users, members, membership_plans, memberships,
 * audit_logs. M2: payments (manual: owner-recorded or member screenshot + owner approval),
 * payment_proofs. Notifications arrive in M3.
 *
 * Tenant isolation: every tenant-owned row carries gym_id. Child rows reference their parent
 * through a COMPOSITE foreign key (gym_id, id), so the database itself refuses a membership
 * that points at another gym's member or plan.
 */

export const gymStatus = pgEnum('gym_status', ['Active', 'Suspended']);
export const userStatus = pgEnum('user_status', ['Active', 'Disabled']);
export const gymRole = pgEnum('gym_role', ['owner', 'member']);
export const gymUserStatus = pgEnum('gym_user_status', ['Active', 'Deactivated']);
export const memberStatus = pgEnum('member_status', ['Invited', 'Active', 'Deactivated']);
export const durationUnit = pgEnum('duration_unit', ['days', 'months']);
export const paymentMethod = pgEnum('payment_method', ['Cash', 'UPI', 'Card', 'Other']);
export const paymentStatus = pgEnum('payment_status', ['Pending', 'Approved', 'Rejected']);
export const paymentSource = pgEnum('payment_source', ['member', 'owner']);

const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const gyms = pgTable('gyms', {
  id: uuid().primaryKey().defaultRandom(),
  name: text().notNull(),
  timezone: text().notNull().default('Asia/Kolkata'),
  currency: text().notNull().default('INR'),
  contactPhone: text('contact_phone'),
  address: text(),
  status: gymStatus().notNull().default('Active'),
  ...timestamps,
});

export const users = pgTable('users', {
  id: uuid().primaryKey().defaultRandom(),
  authProviderId: text('auth_provider_id').notNull().unique(), // Firebase uid
  phone: text().unique(), // E.164, only ever set from a Firebase-verified phone_number claim
  email: text(),
  emailVerified: boolean('email_verified').notNull().default(false),
  name: text(),
  accountStatus: userStatus('account_status').notNull().default('Active'),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  ...timestamps,
});

export const gymUsers = pgTable(
  'gym_users',
  {
    id: uuid().primaryKey().defaultRandom(),
    gymId: uuid('gym_id').notNull().references(() => gyms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    role: gymRole().notNull(),
    status: gymUserStatus().notNull().default('Active'),
    ...timestamps,
  },
  (t) => [
    unique('gym_users_gym_user_uq').on(t.gymId, t.userId),
    index('gym_users_user_idx').on(t.userId),
    // MVP rule enforced by the database, so concurrent "create gym" requests can't both succeed
    uniqueIndex('gym_users_one_owned_gym_uq').on(t.userId).where(sql`role = 'owner'`),
  ],
);

export const members = pgTable(
  'members',
  {
    id: uuid().primaryKey().defaultRandom(),
    gymId: uuid('gym_id').notNull().references(() => gyms.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }), // null until the member signs in
    name: text().notNull(),
    phone: text().notNull(), // E.164
    email: text(),
    notes: text(),
    joinedAt: date('joined_at', { mode: 'string' }).notNull(),
    status: memberStatus().notNull().default('Invited'),
    whatsappOptIn: boolean('whatsapp_opt_in').notNull().default(false),
    consentAt: timestamp('consent_at', { withTimezone: true }),
    consentSource: text('consent_source'),
    // One-time invite code (Google sign-in links the account with it). Only the SHA-256 hash is stored.
    inviteCodeHash: text('invite_code_hash'),
    inviteExpiresAt: timestamp('invite_expires_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    unique('members_gym_phone_uq').on(t.gymId, t.phone), // duplicate mobile within a gym is rejected
    uniqueIndex('members_invite_code_uq').on(t.inviteCodeHash).where(sql`${t.inviteCodeHash} is not null`),
    // A login can be linked to at most one member record per gym.
    uniqueIndex('members_gym_user_uq').on(t.gymId, t.userId).where(sql`${t.userId} is not null`),
    unique('members_gym_id_uq').on(t.gymId, t.id), // target for composite FKs
    index('members_gym_name_idx').on(t.gymId, t.name),
    index('members_phone_idx').on(t.phone),
  ],
);

export const membershipPlans = pgTable(
  'membership_plans',
  {
    id: uuid().primaryKey().defaultRandom(),
    gymId: uuid('gym_id').notNull().references(() => gyms.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    durationValue: integer('duration_value').notNull(),
    durationUnit: durationUnit('duration_unit').notNull(),
    feeAmount: integer('fee_amount').notNull(), // whole rupees
    description: text(),
    active: boolean().notNull().default(true),
    ...timestamps,
  },
  (t) => [
    unique('plans_gym_name_uq').on(t.gymId, t.name),
    unique('plans_gym_id_uq').on(t.gymId, t.id),
    check('plans_fee_positive', sql`${t.feeAmount} > 0`),
    check('plans_duration_positive', sql`${t.durationValue} > 0`),
  ],
);

export const memberships = pgTable(
  'memberships',
  {
    id: uuid().primaryKey().defaultRandom(),
    gymId: uuid('gym_id').notNull().references(() => gyms.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id').notNull(),
    planId: uuid('plan_id').notNull(),
    // Snapshot of the agreed terms — later plan edits never change these (PRD §4.2)
    planNameSnapshot: text('plan_name_snapshot').notNull(),
    feeSnapshot: integer('fee_snapshot').notNull(),
    durationValueSnapshot: integer('duration_value_snapshot').notNull(),
    durationUnitSnapshot: durationUnit('duration_unit_snapshot').notNull(),
    startDate: date('start_date', { mode: 'string' }).notNull(),
    endDate: date('end_date', { mode: 'string' }).notNull(), // inclusive
    renewedFromId: uuid('renewed_from_id'),
    createdByUserId: uuid('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [
    foreignKey({ name: 'memberships_member_fk', columns: [t.gymId, t.memberId], foreignColumns: [members.gymId, members.id] }).onDelete('cascade'),
    foreignKey({ name: 'memberships_plan_fk', columns: [t.gymId, t.planId], foreignColumns: [membershipPlans.gymId, membershipPlans.id] }),
    check('memberships_dates_valid', sql`${t.endDate} >= ${t.startDate}`),
    check('memberships_fee_positive', sql`${t.feeSnapshot} > 0`),
    index('memberships_member_idx').on(t.gymId, t.memberId, t.startDate),
    index('memberships_end_idx').on(t.gymId, t.endDate),
    unique('memberships_gym_id_uq').on(t.gymId, t.id), // target for payments' composite FK
  ],
);

/**
 * No payment gateway: a payment is either recorded by the owner (cash / UPI received at the desk,
 * saved as Approved) or submitted by a member with a UPI screenshot (Pending until the owner
 * approves or rejects it). Only Approved payments count as revenue.
 */
export const payments = pgTable(
  'payments',
  {
    id: uuid().primaryKey().defaultRandom(),
    gymId: uuid('gym_id').notNull().references(() => gyms.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id').notNull(),
    planId: uuid('plan_id'), // the plan the member says they paid for (a hint for the owner)
    membershipId: uuid('membership_id'), // set when approval created / applied to a membership period
    amount: integer().notNull(), // whole rupees
    method: paymentMethod().notNull(),
    reference: text(), // UPI UTR / transaction id
    paidAt: date('paid_at', { mode: 'string' }).notNull(),
    note: text(),
    source: paymentSource().notNull(),
    status: paymentStatus().notNull().default('Pending'),
    submittedByUserId: uuid('submitted_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    rejectionReason: text('rejection_reason'),
    ...timestamps,
  },
  (t) => [
    foreignKey({ name: 'payments_member_fk', columns: [t.gymId, t.memberId], foreignColumns: [members.gymId, members.id] }).onDelete('cascade'),
    foreignKey({ name: 'payments_plan_fk', columns: [t.gymId, t.planId], foreignColumns: [membershipPlans.gymId, membershipPlans.id] }),
    foreignKey({ name: 'payments_membership_fk', columns: [t.gymId, t.membershipId], foreignColumns: [memberships.gymId, memberships.id] }),
    check('payments_amount_positive', sql`${t.amount} > 0`),
    check('payments_rejection_has_reason', sql`${t.status} <> 'Rejected' or ${t.rejectionReason} is not null`),
    // The same UPI reference can't be used twice in a gym (a rejected one may be resubmitted).
    uniqueIndex('payments_gym_reference_uq').on(t.gymId, sql`upper(${t.reference})`).where(sql`${t.reference} is not null and ${t.status} <> 'Rejected'`),
    index('payments_gym_status_idx').on(t.gymId, t.status, t.createdAt),
    index('payments_member_idx').on(t.gymId, t.memberId, t.paidAt),
    index('payments_gym_paid_idx').on(t.gymId, t.paidAt),
  ],
);

/** Screenshot bytes kept apart from `payments` so lists never load them. Served only to the gym's owner or the paying member. */
export const paymentProofs = pgTable('payment_proofs', {
  paymentId: uuid('payment_id').primaryKey().references(() => payments.id, { onDelete: 'cascade' }),
  gymId: uuid('gym_id').notNull().references(() => gyms.id, { onDelete: 'cascade' }),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  data: bytea().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid().primaryKey().defaultRandom(),
    gymId: uuid('gym_id').notNull().references(() => gyms.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text().notNull(),
    entityType: text('entity_type').notNull(),
    entityId: uuid('entity_id'),
    before: jsonb(),
    after: jsonb(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('audit_gym_created_idx').on(t.gymId, t.createdAt)],
);

export type Gym = typeof gyms.$inferSelect;
export type User = typeof users.$inferSelect;
export type Member = typeof members.$inferSelect;
export type Plan = typeof membershipPlans.$inferSelect;
export type Membership = typeof memberships.$inferSelect;
export type Payment = typeof payments.$inferSelect;
