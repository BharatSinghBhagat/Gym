import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { InvitesService } from '../auth/invites.service.js';
import type { Tenant } from '../common/auth-context.js';
import { addDays, computeEndDate, isIsoDate, membershipStatus, todayIn } from '../common/dates.js';
import { normalizeIndianMobile } from '../common/phone.js';
import { rows, type Db } from '../db/db.js';
import { gymUsers, membershipPlans, memberships, members, users, type Member, type Membership } from '../db/schema.js';

/* ───────────── Schemas (also drive Swagger) ───────────── */

const isoDate = z.string().refine(isIsoDate, 'Use a valid date in YYYY-MM-DD format');
const mobile = z.string().transform((v, ctx) => {
  const n = normalizeIndianMobile(v);
  if (!n) ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' });
  return n ?? '';
});

export const membershipInputSchema = z.object({
  planId: z.uuid(),
  startDate: isoDate,
  /** Optional custom length in days, overriding the plan's duration (PRD §4.2). */
  customDays: z.number().int().min(1).max(730).optional(),
});

export const createMemberSchema = z.object({
  name: z.string().trim().min(2).max(80),
  phone: mobile,
  email: z.email().nullish(),
  notes: z.string().trim().max(500).nullish(),
  joinedAt: isoDate.optional(),
  whatsappOptIn: z.boolean().default(false),
  membership: membershipInputSchema.optional(),
});

export const updateMemberSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  /** WhatsApp number — owner only (the member's /me/profile schema has no phone field). Used for invites and reminders. */
  phone: mobile.optional(),
  email: z.email().nullish(),
  notes: z.string().trim().max(500).nullish(),
  whatsappOptIn: z.boolean().optional(),
});

export const memberStatusSchema = z.object({ status: z.enum(['Active', 'Deactivated']) });

export const renewSchema = membershipInputSchema.extend({
  /** The owner must explicitly confirm the dates shown in the UI (PRD §4.3). */
  confirmed: z.literal(true, { error: 'Confirm the new membership dates before saving' }),
});

export const listQuerySchema = z.object({
  search: z.string().trim().max(80).optional(),
  status: z.enum(['Invited', 'Active', 'Deactivated']).optional(),
  membershipStatus: z.enum(['Active', 'Upcoming', 'Expired', 'None']).optional(),
  planId: z.uuid().optional(),
  expiry: z.enum(['today', '7d', '30d', 'past']).optional(),
  joined: z.enum(['30d', '90d', '365d', 'older']).optional(),
  sort: z.enum(['name', '-name', 'expiry', '-expiry', 'joined', '-joined']).default('name'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().refine((n) => [10, 25, 50, 100].includes(n), 'limit must be 10, 25, 50 or 100').default(10),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

/* ───────────── Views ───────────── */

export const membershipView = (m: Membership, today: string) => ({
  id: m.id,
  planId: m.planId,
  planName: m.planNameSnapshot,
  fee: m.feeSnapshot,
  durationValue: m.durationValueSnapshot,
  durationUnit: m.durationUnitSnapshot,
  startDate: m.startDate,
  endDate: m.endDate,
  status: membershipStatus(m, today),
  renewedFromId: m.renewedFromId,
  createdAt: m.createdAt,
});

const memberView = (m: Member) => ({
  id: m.id, name: m.name, phone: m.phone, email: m.email, notes: m.notes, joinedAt: m.joinedAt, status: m.status,
  whatsappOptIn: m.whatsappOptIn, consentAt: m.consentAt, consentSource: m.consentSource, linked: m.userId !== null,
  inviteExpiresAt: m.userId === null && m.inviteExpiresAt && m.inviteExpiresAt > new Date() ? m.inviteExpiresAt : null,
});

interface ListRow {
  id: string; name: string; phone: string; email: string | null; joined_at: string; status: Member['status'];
  whatsapp_opt_in: boolean; user_id: string | null;
  cur_id: string | null; cur_plan_id: string | null; cur_plan_name: string | null; cur_fee: number | null; cur_start: string | null; cur_end: string | null;
  next_start: string | null; next_end: string | null; next_plan_name: string | null;
  ms_status: 'Active' | 'Upcoming' | 'Expired' | 'None'; pay_status: 'Paid' | 'Pending' | 'Unpaid' | 'Rejected' | null; total: string | number;
}

const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return (err.code ?? err.cause?.code) === '23505';
};

@Injectable()
export class MembersService {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly audit: AuditService, private readonly invites: InvitesService) {}

  /**
   * Server-side filtered/sorted/paginated member grid (PRD §4.6).
   * "Current" membership per member = the one active today; else the next upcoming; else the most recent expired.
   * All values are bound parameters — no string interpolation of user input.
   */
  async list(t: Tenant, q: ListQuery) {
    const today = todayIn(t.timezone);
    const where: SQL[] = [sql`m.gym_id = ${t.gymId}`];

    if (q.search) {
      const term = q.search.replace(/[\\%_]/g, (c) => `\\${c}`);
      const digits = q.search.replace(/\D/g, '');
      where.push(digits.length >= 3 ? sql`(m.name ilike ${`%${term}%`} or m.phone like ${`%${digits}%`})` : sql`m.name ilike ${`%${term}%`}`);
    }
    if (q.status) where.push(sql`m.status = ${q.status}`);
    if (q.planId) where.push(sql`c.plan_id = ${q.planId}`);
    if (q.membershipStatus === 'None') where.push(sql`c.id is null`);
    if (q.membershipStatus === 'Active') where.push(sql`c.start_date <= ${today} and c.end_date >= ${today}`);
    if (q.membershipStatus === 'Upcoming') where.push(sql`c.start_date > ${today}`);
    if (q.membershipStatus === 'Expired') where.push(sql`c.end_date < ${today}`);
    if (q.expiry === 'today') where.push(sql`c.end_date = ${today}`);
    if (q.expiry === '7d') where.push(sql`c.end_date between ${today} and ${addDays(today, 7)}`);
    if (q.expiry === '30d') where.push(sql`c.end_date between ${today} and ${addDays(today, 30)}`);
    if (q.expiry === 'past') where.push(sql`c.end_date < ${today}`);
    if (q.joined === 'older') where.push(sql`m.joined_at < ${addDays(today, -365)}`);
    else if (q.joined) where.push(sql`m.joined_at >= ${addDays(today, -Number(q.joined.replace('d', '')))}`);

    const dir = q.sort.startsWith('-') ? sql`desc` : sql`asc`;
    const key = q.sort.replace('-', '');
    const order = key === 'expiry' ? sql`c.end_date ${dir} nulls last` : key === 'joined' ? sql`m.joined_at ${dir}` : sql`lower(m.name) ${dir}`;
    const offset = (q.page - 1) * q.limit;

    const result = await this.db.execute(sql`
      with cur as (
        select distinct on (ms.member_id) ms.*
        from memberships ms
        where ms.gym_id = ${t.gymId}
        order by ms.member_id,
          (case when ms.start_date <= ${today} and ms.end_date >= ${today} then 0 when ms.start_date > ${today} then 1 else 2 end),
          (case when ms.start_date > ${today} then ms.start_date end) asc nulls last,
          ms.end_date desc
      ),
      nxt as (
        select distinct on (ms.member_id) ms.*
        from memberships ms
        where ms.gym_id = ${t.gymId} and ms.start_date > ${today}
        order by ms.member_id, ms.start_date asc
      )
      select m.id, m.name, m.phone, m.email, m.joined_at::text as joined_at, m.status, m.whatsapp_opt_in, m.user_id,
        c.id as cur_id, c.plan_id as cur_plan_id, c.plan_name_snapshot as cur_plan_name, c.fee_snapshot as cur_fee,
        c.start_date::text as cur_start, c.end_date::text as cur_end,
        n.start_date::text as next_start, n.end_date::text as next_end, n.plan_name_snapshot as next_plan_name,
        case when c.id is null then 'None' when c.start_date > ${today} then 'Upcoming' when c.end_date < ${today} then 'Expired' else 'Active' end as ms_status,
        case
          when exists (select 1 from payments p where p.gym_id = m.gym_id and p.member_id = m.id and p.status = 'Pending') then 'Pending'
          when c.id is null then null
          when exists (select 1 from payments p where p.gym_id = m.gym_id and p.membership_id = c.id and p.status = 'Approved') then 'Paid'
          when exists (select 1 from payments p where p.gym_id = m.gym_id and p.member_id = m.id and p.status = 'Rejected' and p.created_at >= c.created_at) then 'Rejected'
          else 'Unpaid'
        end as pay_status,
        count(*) over () as total
      from members m
      left join cur c on c.member_id = m.id
      left join nxt n on n.member_id = m.id and n.id <> c.id
      where ${sql.join(where, sql` and `)}
      order by ${order}, m.id
      limit ${q.limit} offset ${offset}
    `);
    const list = rows<ListRow>(result);

    let total = list.length ? Number(list[0].total) : 0;
    if (!list.length && q.page > 1) {
      // Page past the end: still report the real total so the UI can jump back.
      const c = await this.db.execute(sql`
        with cur as (
          select distinct on (ms.member_id) ms.* from memberships ms where ms.gym_id = ${t.gymId}
          order by ms.member_id,
            (case when ms.start_date <= ${today} and ms.end_date >= ${today} then 0 when ms.start_date > ${today} then 1 else 2 end),
            (case when ms.start_date > ${today} then ms.start_date end) asc nulls last, ms.end_date desc)
        select count(*)::int as n from members m left join cur c on c.member_id = m.id where ${sql.join(where, sql` and `)}`);
      total = Number(rows<{ n: number }>(c)[0]?.n ?? 0);
    }

    return {
      today,
      page: q.page,
      limit: q.limit,
      total,
      items: list.map((r) => ({
        id: r.id,
        name: r.name,
        phone: r.phone,
        email: r.email,
        joinedAt: r.joined_at,
        status: r.status,
        whatsappOptIn: r.whatsapp_opt_in,
        linked: r.user_id !== null,
        current: r.cur_id
          ? { id: r.cur_id, planId: r.cur_plan_id, planName: r.cur_plan_name, fee: r.cur_fee, startDate: r.cur_start, endDate: r.cur_end }
          : null,
        next: r.next_start ? { planName: r.next_plan_name, startDate: r.next_start, endDate: r.next_end } : null,
        membershipStatus: r.ms_status,
        daysLeft: r.cur_end ? Math.round((Date.parse(r.cur_end) - Date.parse(today)) / 86_400_000) : null,
        /** Pending: a submission awaits review · Paid: the current period has an approved payment · Unpaid: it has none. */
        paymentStatus: r.pay_status,
      })),
    };
  }

  private async getMember(t: Tenant, id: string, db: Db = this.db, lock = false) {
    const q = db.select().from(members).where(and(eq(members.gymId, t.gymId), eq(members.id, id)));
    // FOR UPDATE serialises concurrent writes for the same member (e.g. two renewals racing the overlap check)
    const [m] = lock ? await q.for('update') : await q;
    if (!m) throw new NotFoundException('Member not found'); // identical for "other gym's member"
    return m;
  }

  async detail(t: Tenant, id: string) {
    const today = todayIn(t.timezone);
    const m = await this.getMember(t, id);
    const history = await this.db
      .select()
      .from(memberships)
      .where(and(eq(memberships.gymId, t.gymId), eq(memberships.memberId, id)))
      .orderBy(desc(memberships.startDate));
    return { today, ...memberView(m), memberships: history.map((h) => membershipView(h, today)) };
  }

  /** Builds a membership row with a snapshot of the plan's current terms. Also used by payment approval (same transaction). */
  async buildMembership(tx: Db, t: Tenant, memberId: string, input: z.infer<typeof membershipInputSchema>) {
    const [plan] = await tx.select().from(membershipPlans).where(and(eq(membershipPlans.gymId, t.gymId), eq(membershipPlans.id, input.planId)));
    if (!plan) throw new NotFoundException('Plan not found');
    if (!plan.active) throw new BadRequestException('This plan is inactive — activate it or choose another plan');

    const value = input.customDays ?? plan.durationValue;
    const unit = input.customDays ? ('days' as const) : plan.durationUnit;
    const endDate = computeEndDate(input.startDate, value, unit);

    // Integrity: a member can't hold two overlapping periods (prevents accidental double renewals).
    const [overlap] = await tx
      .select({ id: memberships.id, startDate: memberships.startDate, endDate: memberships.endDate })
      .from(memberships)
      .where(and(eq(memberships.gymId, t.gymId), eq(memberships.memberId, memberId), sql`${memberships.startDate} <= ${endDate} and ${memberships.endDate} >= ${input.startDate}`))
      .limit(1);
    if (overlap) throw new ConflictException(`These dates overlap an existing membership (${overlap.startDate} → ${overlap.endDate}). Choose a start date after ${overlap.endDate}.`);

    const [prev] = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(and(eq(memberships.gymId, t.gymId), eq(memberships.memberId, memberId)))
      .orderBy(desc(memberships.endDate))
      .limit(1);

    return {
      gymId: t.gymId, memberId, planId: plan.id, planNameSnapshot: plan.name, feeSnapshot: plan.feeAmount,
      durationValueSnapshot: value, durationUnitSnapshot: unit, startDate: input.startDate, endDate,
      renewedFromId: prev?.id ?? null, createdByUserId: t.userId,
    };
  }

  async create(t: Tenant, input: z.infer<typeof createMemberSchema>) {
    const today = todayIn(t.timezone);
    try {
      return await this.db.transaction(async (txRaw) => {
        const tx = txRaw as unknown as Db;
        // If this phone already belongs to a verified account, link straight away.
        const [existingUser] = await tx.select().from(users).where(eq(users.phone, input.phone)).limit(1);
        const [m] = await tx
          .insert(members)
          .values({
            gymId: t.gymId, name: input.name, phone: input.phone, email: input.email ?? null, notes: input.notes ?? null,
            joinedAt: input.joinedAt ?? input.membership?.startDate ?? today,
            whatsappOptIn: input.whatsappOptIn, consentAt: input.whatsappOptIn ? new Date() : null, consentSource: input.whatsappOptIn ? 'owner_recorded' : null,
            userId: existingUser?.id ?? null, status: existingUser ? 'Active' : 'Invited',
          })
          .returning();
        if (existingUser) await tx.insert(gymUsers).values({ gymId: t.gymId, userId: existingUser.id, role: 'member' }).onConflictDoNothing();

        let created: Membership | undefined;
        if (input.membership) [created] = await tx.insert(memberships).values(await this.buildMembership(tx, t, m.id, input.membership)).returning();

        await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'member.created', entityType: 'member', entityId: m.id, after: { ...memberView(m), membership: created && membershipView(created, today) } }, tx);
        // Invite code for Google sign-in, shown once to the owner to share on WhatsApp.
        const invite = existingUser ? null : await this.invites.issue(t, m.id, tx);
        return { today, ...memberView(m), inviteExpiresAt: invite?.expiresAt ?? null, memberships: created ? [membershipView(created, today)] : [], invite };
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A member with this mobile number already exists in your gym');
      throw e;
    }
  }

  async update(t: Tenant, id: string, input: z.infer<typeof updateMemberSchema>, source: 'owner_recorded' | 'member_self' = 'owner_recorded') {
    // Defence in depth: only the owner may change the WhatsApp number, whatever the caller passes.
    if (source !== 'owner_recorded' && 'phone' in input) {
      const { phone: _ignored, ...rest } = input;
      input = rest;
    }
    try {
      return await this.updateTx(t, id, input, source);
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('Another member already has this WhatsApp number');
      throw e;
    }
  }

  private async updateTx(t: Tenant, id: string, input: z.infer<typeof updateMemberSchema>, source: 'owner_recorded' | 'member_self') {
    return this.db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;
      const before = await this.getMember(t, id, tx);
      const consentChange =
        input.whatsappOptIn === undefined || input.whatsappOptIn === before.whatsappOptIn
          ? {}
          : { consentAt: new Date(), consentSource: input.whatsappOptIn ? source : `${source}:opt_out` };
      const [m] = await tx
        .update(members)
        .set({ ...input, ...consentChange, updatedAt: new Date() })
        .where(and(eq(members.gymId, t.gymId), eq(members.id, id)))
        .returning();
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'member.updated', entityType: 'member', entityId: id, before: memberView(before), after: memberView(m) }, tx);
      return memberView(m);
    });
  }

  /** Deactivation preserves all history; it only removes portal access. */
  async setStatus(t: Tenant, id: string, status: 'Active' | 'Deactivated') {
    return this.db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;
      const before = await this.getMember(t, id, tx);
      const next = status === 'Deactivated' ? 'Deactivated' : before.userId ? 'Active' : 'Invited';
      const [m] = await tx.update(members).set({ status: next, updatedAt: new Date() }).where(and(eq(members.gymId, t.gymId), eq(members.id, id))).returning();
      if (m.userId)
        await tx
          .update(gymUsers)
          .set({ status: status === 'Deactivated' ? 'Deactivated' : 'Active', updatedAt: new Date() })
          .where(and(eq(gymUsers.gymId, t.gymId), eq(gymUsers.userId, m.userId), eq(gymUsers.role, 'member')));
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: status === 'Deactivated' ? 'member.deactivated' : 'member.reactivated', entityType: 'member', entityId: id, before: { status: before.status }, after: { status: next } }, tx);
      return memberView(m);
    });
  }

  async addMembership(t: Tenant, memberId: string, input: z.infer<typeof membershipInputSchema>) {
    const today = todayIn(t.timezone);
    return this.db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;
      const m = await this.getMember(t, memberId, tx, true);
      if (m.status === 'Deactivated') throw new BadRequestException('Reactivate this member before renewing');
      const [ms] = await tx.insert(memberships).values(await this.buildMembership(tx, t, memberId, input)).returning();
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'membership.created', entityType: 'membership', entityId: ms.id, after: membershipView(ms, today) }, tx);
      return membershipView(ms, today);
    });
  }

  async listMemberships(t: Tenant, memberId: string) {
    const today = todayIn(t.timezone);
    await this.getMember(t, memberId);
    const list = await this.db.select().from(memberships).where(and(eq(memberships.gymId, t.gymId), eq(memberships.memberId, memberId))).orderBy(asc(memberships.startDate));
    return list.map((m) => membershipView(m, today));
  }
}
