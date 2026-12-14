import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import type { Tenant } from '../common/auth-context.js';
import { addDays, isIsoDate, todayIn } from '../common/dates.js';
import { rows, type Db } from '../db/db.js';
import { membershipPlans, memberships, members, paymentProofs, payments, type Membership, type Payment } from '../db/schema.js';
import { membershipInputSchema, membershipView, MembersService } from '../members/members.service.js';

/*
 * Manual payments — no gateway. Two ways in:
 *   1. Owner records cash / UPI received at the desk → saved as Approved straight away.
 *   2. Member pays to the gym's UPI QR and uploads the screenshot → Pending until the owner
 *      approves (optionally renewing the membership in the same transaction) or rejects it.
 * Approval never extends a membership on its own: the owner must pick and confirm the dates.
 */

/* ───────────── Schemas ───────────── */

const isoDate = z.string().refine(isIsoDate, 'Use a valid date in YYYY-MM-DD format');
const reference = z
  .string()
  .trim()
  .max(40)
  .transform((v) => v.replace(/\s+/g, '').toUpperCase())
  .refine((v) => v === '' || /^[A-Z0-9-]{6,40}$/.test(v), 'The UPI reference / UTR should be 6–40 letters or digits')
  .transform((v) => v || null)
  .nullish();
const amount = z.number().int().min(1, 'Enter the amount paid').max(1_000_000);

/** Renewal applied together with a payment. `confirmed` means the owner has seen the computed dates. */
const renewalSchema = membershipInputSchema.extend({
  confirmed: z.literal(true, { error: 'Confirm the new membership dates before saving' }),
});

export const recordPaymentSchema = z.object({
  memberId: z.uuid(),
  amount,
  method: z.enum(['Cash', 'UPI', 'Card', 'Other']),
  reference,
  paidAt: isoDate,
  note: z.string().trim().max(300).nullish(),
  renewal: renewalSchema.optional(),
});

/** data:image/jpeg;base64,… — the browser compresses screenshots before upload. */
export const MAX_PROOF_BYTES = 1_500_000;
const proof = z.string().max(Math.ceil((MAX_PROOF_BYTES * 4) / 3) + 100, 'The screenshot is too large — use one under 1.5 MB');

export const submitPaymentSchema = z.object({
  amount,
  method: z.enum(['UPI', 'Other']).default('UPI'),
  reference,
  paidAt: isoDate,
  planId: z.uuid().nullish(),
  note: z.string().trim().max(300).nullish(),
  proof,
});

export const approveSchema = z.object({ renewal: renewalSchema.optional() });
export const rejectSchema = z.object({ reason: z.string().trim().min(3, 'Tell the member why (at least 3 characters)').max(300) });

export const paymentListSchema = z.object({
  search: z.string().trim().max(80).optional(),
  status: z.enum(['Pending', 'Approved', 'Rejected']).optional(),
  method: z.enum(['Cash', 'UPI', 'Card', 'Other']).optional(),
  range: z.enum(['today', '7d', 'month', '90d']).optional(),
  memberId: z.uuid().optional(),
  sort: z.enum(['status', 'date', '-date', 'amount', '-amount']).default('status'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().refine((n) => [10, 25, 50, 100].includes(n), 'limit must be 10, 25, 50 or 100').default(10),
});
export type PaymentListQuery = z.infer<typeof paymentListSchema>;

/* ───────────── Helpers ───────────── */

/** Decodes a data URL and checks the bytes really are a JPEG / PNG / WebP (the declared type is not trusted). */
export function decodeProof(dataUrl: string): { mimeType: string; data: Buffer } {
  const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!m) throw new BadRequestException('Upload the payment screenshot as a JPG, PNG or WebP image');
  const data = Buffer.from(m[1], 'base64');
  if (data.length < 100) throw new BadRequestException('The screenshot looks empty — please choose it again');
  if (data.length > MAX_PROOF_BYTES) throw new BadRequestException('The screenshot is too large — use one under 1.5 MB');
  const isJpeg = data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  const isPng = data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isWebp = data.subarray(0, 4).toString('latin1') === 'RIFF' && data.subarray(8, 12).toString('latin1') === 'WEBP';
  const mimeType = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : isWebp ? 'image/webp' : null;
  if (!mimeType) throw new BadRequestException('That file is not a valid image');
  return { mimeType, data };
}

function checkPaidAt(paidAt: string, today: string) {
  if (paidAt > today) throw new BadRequestException("The payment date can't be in the future");
  if (paidAt < addDays(today, -365)) throw new BadRequestException('The payment date is more than a year ago');
}

const isUniqueViolation = (e: unknown, constraint?: string) => {
  const err = e as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const code = err.code ?? err.cause?.code;
  const name = err.constraint ?? err.cause?.constraint;
  return code === '23505' && (!constraint || !name || name === constraint);
};
const duplicateRef = () => new ConflictException('This UPI reference / UTR is already recorded for another payment');

interface PaymentRow {
  id: string; member_id: string; member_name: string; member_phone: string; amount: number; method: Payment['method'];
  reference: string | null; paid_at: string; note: string | null; source: Payment['source']; status: Payment['status'];
  plan_id: string | null; plan_name: string | null; membership_id: string | null; created_at: string | Date;
  reviewed_at: string | Date | null; reviewed_by_name: string | null; rejection_reason: string | null; has_proof: boolean;
  total?: string | number;
}

const view = (r: PaymentRow) => ({
  id: r.id,
  memberId: r.member_id,
  memberName: r.member_name,
  memberPhone: r.member_phone,
  amount: r.amount,
  method: r.method,
  reference: r.reference,
  paidAt: r.paid_at,
  note: r.note,
  source: r.source,
  status: r.status,
  planId: r.plan_id,
  planName: r.plan_name,
  membershipId: r.membership_id,
  hasProof: r.has_proof,
  submittedAt: new Date(r.created_at).toISOString(),
  reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : null,
  reviewedBy: r.reviewed_by_name,
  rejectionReason: r.rejection_reason,
});

const SELECT = sql`
  select p.id, p.member_id, m.name as member_name, m.phone as member_phone, p.amount, p.method, p.reference,
    p.paid_at::text as paid_at, p.note, p.source, p.status, p.plan_id, pl.name as plan_name, p.membership_id,
    p.created_at, p.reviewed_at, p.rejection_reason, coalesce(ru.name, case when p.reviewed_by_user_id is not null then 'Owner' end) as reviewed_by_name,
    exists (select 1 from payment_proofs pp where pp.payment_id = p.id) as has_proof`;
const FROM = sql`
  from payments p
  join members m on m.gym_id = p.gym_id and m.id = p.member_id
  left join membership_plans pl on pl.gym_id = p.gym_id and pl.id = p.plan_id
  left join users ru on ru.id = p.reviewed_by_user_id`;

@Injectable()
export class PaymentsService {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly audit: AuditService, private readonly members: MembersService) {}

  /* ───── Reads ───── */

  async list(t: Tenant, q: PaymentListQuery) {
    const today = todayIn(t.timezone);
    const where: SQL[] = [sql`p.gym_id = ${t.gymId}`];
    if (q.memberId) where.push(sql`p.member_id = ${q.memberId}`);
    if (q.method) where.push(sql`p.method = ${q.method}`);
    if (q.range) {
      const from = q.range === 'today' ? today : q.range === '7d' ? addDays(today, -6) : q.range === 'month' ? `${today.slice(0, 7)}-01` : addDays(today, -89);
      where.push(sql`p.paid_at >= ${from}`);
    }
    if (q.search) {
      const term = q.search.replace(/[\\%_]/g, (c) => `\\${c}`);
      const digits = q.search.replace(/\D/g, '');
      const ref = q.search.replace(/\s+/g, '').toUpperCase();
      where.push(
        digits.length >= 3
          ? sql`(m.name ilike ${`%${term}%`} or m.phone like ${`%${digits}%`} or p.reference like ${`%${ref}%`})`
          : sql`(m.name ilike ${`%${term}%`} or p.reference like ${`%${ref}%`})`,
      );
    }
    // Tab counts ignore the status filter so every tab shows its own number.
    const base = sql.join(where, sql` and `);
    const [counts] = rows<{ all: number; pending: number; approved: number; rejected: number }>(
      await this.db.execute(sql`select count(*)::int as all,
        count(*) filter (where p.status = 'Pending')::int as pending,
        count(*) filter (where p.status = 'Approved')::int as approved,
        count(*) filter (where p.status = 'Rejected')::int as rejected
        from payments p join members m on m.gym_id = p.gym_id and m.id = p.member_id where ${base}`),
    );
    if (q.status) where.push(sql`p.status = ${q.status}`);

    const dir = q.sort.startsWith('-') ? sql`desc` : sql`asc`;
    const key = q.sort.replace('-', '');
    const order =
      key === 'amount' ? sql`p.amount ${dir}, p.created_at desc`
      : key === 'date' ? sql`p.paid_at ${dir}, p.created_at ${dir}`
      : sql`(case p.status when 'Pending' then 0 when 'Rejected' then 1 else 2 end), p.created_at desc`;
    const list = rows<PaymentRow>(
      await this.db.execute(sql`${SELECT}, count(*) over () as total ${FROM}
        where ${sql.join(where, sql` and `)} order by ${order}, p.id limit ${q.limit} offset ${(q.page - 1) * q.limit}`),
    );
    const total = list.length ? Number(list[0].total) : q.status ? counts[q.status.toLowerCase() as 'pending'] : counts.all;
    return {
      today,
      page: q.page,
      limit: q.limit,
      total,
      counts: { all: counts.all, Pending: counts.pending, Approved: counts.approved, Rejected: counts.rejected },
      items: list.map(view),
    };
  }

  private async getRow(t: Tenant, id: string, memberId?: string) {
    const [r] = rows<PaymentRow>(
      await this.db.execute(sql`${SELECT} ${FROM} where p.gym_id = ${t.gymId} and p.id = ${id} ${memberId ? sql`and p.member_id = ${memberId}` : sql``}`),
    );
    if (!r) throw new NotFoundException('Payment not found'); // also what another gym's / member's payment returns
    return r;
  }

  /** Detail for review: the payment plus the member's membership context and a suggested renewal start. */
  async detail(t: Tenant, id: string) {
    const today = todayIn(t.timezone);
    const p = view(await this.getRow(t, id));
    const history = await this.db
      .select()
      .from(memberships)
      .where(and(eq(memberships.gymId, t.gymId), eq(memberships.memberId, p.memberId)))
      .orderBy(desc(memberships.endDate));
    const periods = history.map((h) => membershipView(h, today));
    const current = periods.find((h) => h.status === 'Active') ?? periods.find((h) => h.status === 'Upcoming') ?? periods[0] ?? null;
    const latest = periods[0] ?? null;
    // Renew from the day after the latest period if it hasn't ended yet; otherwise from today.
    const suggestedStart = latest && latest.endDate >= today ? addDays(latest.endDate, 1) : today;
    const [member] = await this.db.select({ status: members.status }).from(members).where(and(eq(members.gymId, t.gymId), eq(members.id, p.memberId)));
    return { today, ...p, memberStatus: member.status, current, latest, suggestedStart };
  }

  async proof(t: Tenant, id: string, memberId?: string) {
    await this.getRow(t, id, memberId);
    const [pr] = await this.db.select().from(paymentProofs).where(and(eq(paymentProofs.gymId, t.gymId), eq(paymentProofs.paymentId, id)));
    if (!pr) throw new NotFoundException('No screenshot was uploaded for this payment');
    return pr;
  }

  async listMine(t: Tenant) {
    const list = rows<PaymentRow>(
      await this.db.execute(sql`${SELECT} ${FROM} where p.gym_id = ${t.gymId} and p.member_id = ${t.memberId} order by p.created_at desc limit 50`),
    );
    // Members don't need to see which staff account reviewed it.
    return list.map((r) => ({ ...view(r), reviewedBy: undefined, memberPhone: undefined }));
  }

  /* ───── Writes ───── */

  private async applyRenewal(tx: Db, t: Tenant, memberId: string, renewal: z.infer<typeof renewalSchema>) {
    const today = todayIn(t.timezone);
    const [m] = await tx.select().from(members).where(and(eq(members.gymId, t.gymId), eq(members.id, memberId))).for('update');
    if (m.status === 'Deactivated') throw new BadRequestException('Reactivate this member before renewing');
    const { confirmed: _c, ...input } = renewal;
    const [ms] = await tx.insert(memberships).values(await this.members.buildMembership(tx, t, memberId, input)).returning();
    await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'membership.created', entityType: 'membership', entityId: ms.id, after: membershipView(ms, today) }, tx);
    return ms;
  }

  /**
   * Without a renewal, a payment pays for the member's current period (active, else next upcoming, else latest),
   * as long as that period has no approved payment yet. Otherwise it stays unlinked (e.g. an advance or a part-payment).
   */
  private async currentUnpaidPeriod(tx: Db, t: Tenant, memberId: string) {
    const today = todayIn(t.timezone);
    const [r] = rows<{ id: string; plan_id: string }>(
      await tx.execute(sql`select ms.id, ms.plan_id from memberships ms
        where ms.gym_id = ${t.gymId} and ms.member_id = ${memberId}
          and not exists (select 1 from payments p where p.gym_id = ms.gym_id and p.membership_id = ms.id and p.status = 'Approved')
        order by (case when ms.start_date <= ${today} and ms.end_date >= ${today} then 0 when ms.start_date > ${today} then 1 else 2 end),
          (case when ms.start_date > ${today} then ms.start_date end) asc nulls last, ms.end_date desc
        limit 1`),
    );
    // Only the period that is the member's current one counts — never silently pay off an old expired period while a newer one exists.
    const [cur] = rows<{ id: string }>(
      await tx.execute(sql`select ms.id from memberships ms where ms.gym_id = ${t.gymId} and ms.member_id = ${memberId}
        order by (case when ms.start_date <= ${today} and ms.end_date >= ${today} then 0 when ms.start_date > ${today} then 1 else 2 end),
          (case when ms.start_date > ${today} then ms.start_date end) asc nulls last, ms.end_date desc limit 1`),
    );
    return r && cur && r.id === cur.id ? { id: r.id, planId: r.plan_id } : undefined;
  }

  /** Owner records money received directly (cash at the desk, UPI to the owner's phone…). Saved as Approved. */
  async record(t: Tenant, input: z.infer<typeof recordPaymentSchema>) {
    const today = todayIn(t.timezone);
    checkPaidAt(input.paidAt, today);
    try {
      const id = await this.db.transaction(async (txRaw) => {
        const tx = txRaw as unknown as Db;
        const [m] = await tx.select({ id: members.id }).from(members).where(and(eq(members.gymId, t.gymId), eq(members.id, input.memberId)));
        if (!m) throw new NotFoundException('Member not found');
        const ms = input.renewal ? await this.applyRenewal(tx, t, input.memberId, input.renewal) : await this.currentUnpaidPeriod(tx, t, input.memberId);
        const [p] = await tx
          .insert(payments)
          .values({
            gymId: t.gymId, memberId: input.memberId, planId: ms?.planId ?? null, membershipId: ms?.id ?? null,
            amount: input.amount, method: input.method, reference: input.method === 'Cash' ? null : (input.reference ?? null),
            paidAt: input.paidAt, note: input.note ?? null, source: 'owner', status: 'Approved',
            submittedByUserId: t.userId, reviewedByUserId: t.userId, reviewedAt: new Date(),
          })
          .returning();
        await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'payment.recorded', entityType: 'payment', entityId: p.id, after: { ...p, renewal: input.renewal && ms && membershipView(ms as Membership, today) } }, tx);
        return p.id;
      });
      return this.detail(t, id);
    } catch (e) {
      if (isUniqueViolation(e, 'payments_gym_reference_uq')) throw duplicateRef();
      throw e;
    }
  }

  /** Member uploads a UPI screenshot. Pending until the owner reviews it. */
  async submit(t: Tenant, input: z.infer<typeof submitPaymentSchema>) {
    const today = todayIn(t.timezone);
    checkPaidAt(input.paidAt, today);
    const file = decodeProof(input.proof);
    try {
      const id = await this.db.transaction(async (txRaw) => {
        const tx = txRaw as unknown as Db;
        // Lock the member row so two quick submissions can't both slip past the pending limit.
        await tx.select({ id: members.id }).from(members).where(and(eq(members.gymId, t.gymId), eq(members.id, t.memberId!))).for('update');
        const [{ n }] = rows<{ n: number }>(await tx.execute(sql`select count(*)::int as n from payments where gym_id = ${t.gymId} and member_id = ${t.memberId} and status = 'Pending'`));
        if (n >= 3) throw new ConflictException('You already have 3 payments waiting for review. Please wait for the gym to check them.');
        if (input.planId) {
          const [plan] = await tx.select({ id: membershipPlans.id, active: membershipPlans.active }).from(membershipPlans).where(and(eq(membershipPlans.gymId, t.gymId), eq(membershipPlans.id, input.planId)));
          if (!plan?.active) throw new NotFoundException('Plan not found');
        }
        const [p] = await tx
          .insert(payments)
          .values({
            gymId: t.gymId, memberId: t.memberId!, planId: input.planId ?? null, amount: input.amount, method: input.method,
            reference: input.reference ?? null, paidAt: input.paidAt, note: input.note ?? null, source: 'member', status: 'Pending',
            submittedByUserId: t.userId,
          })
          .returning();
        await tx.insert(paymentProofs).values({ paymentId: p.id, gymId: t.gymId, mimeType: file.mimeType, sizeBytes: file.data.length, data: file.data });
        await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'payment.submitted', entityType: 'payment', entityId: p.id, after: { ...p, proofBytes: file.data.length } }, tx);
        // TODO(M3): WhatsApp the owner "new payment to review".
        return p.id;
      });
      return view(await this.getRow(t, id, t.memberId!));
    } catch (e) {
      if (isUniqueViolation(e, 'payments_gym_reference_uq')) throw duplicateRef();
      throw e;
    }
  }

  /** Locks the payment and refuses anything that isn't Pending, so double-clicks / two tabs can't approve twice. */
  private async lockPending(tx: Db, t: Tenant, id: string) {
    const [p] = await tx.select().from(payments).where(and(eq(payments.gymId, t.gymId), eq(payments.id, id))).for('update');
    if (!p) throw new NotFoundException('Payment not found');
    if (p.status !== 'Pending') throw new ConflictException(`This payment was already ${p.status.toLowerCase()}`);
    return p;
  }

  async approve(t: Tenant, id: string, input: z.infer<typeof approveSchema>) {
    const today = todayIn(t.timezone);
    await this.db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;
      const before = await this.lockPending(tx, t, id);
      const ms = input.renewal ? await this.applyRenewal(tx, t, before.memberId, input.renewal) : await this.currentUnpaidPeriod(tx, t, before.memberId);
      const [p] = await tx
        .update(payments)
        .set({ status: 'Approved', reviewedByUserId: t.userId, reviewedAt: new Date(), membershipId: ms?.id ?? null, planId: ms?.planId ?? before.planId, updatedAt: new Date() })
        .where(and(eq(payments.gymId, t.gymId), eq(payments.id, id)))
        .returning();
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'payment.approved', entityType: 'payment', entityId: id, before: { status: before.status }, after: { status: p.status, membershipId: p.membershipId, renewal: input.renewal && ms && membershipView(ms as Membership, today) } }, tx);
      // TODO(M3): WhatsApp the member "payment approved".
    });
    return this.detail(t, id);
  }

  async reject(t: Tenant, id: string, reason: string) {
    await this.db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;
      const before = await this.lockPending(tx, t, id);
      await tx
        .update(payments)
        .set({ status: 'Rejected', reviewedByUserId: t.userId, reviewedAt: new Date(), rejectionReason: reason, updatedAt: new Date() })
        .where(and(eq(payments.gymId, t.gymId), eq(payments.id, id)));
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'payment.rejected', entityType: 'payment', entityId: id, before: { status: before.status }, after: { status: 'Rejected', reason } }, tx);
      // TODO(M3): WhatsApp the member the reason.
    });
    return this.detail(t, id);
  }

  /**
   * Deletes screenshots of reviewed (Approved / Rejected) payments older than PROOF_RETENTION_DAYS (default 180),
   * keeping the payment rows. Pending payments always keep their screenshot. One SQL statement:
   * delete + one audit row per affected gym. Keeps the free 0.5 GB database from filling up.
   */
  async pruneOldProofs(now = new Date()) {
    const days = Math.max(1, Number(process.env.PROOF_RETENTION_DAYS ?? 180) || 180);
    const cutoff = new Date(now.getTime() - days * 86_400_000);
    const [r] = rows<{ total: number; gyms: number }>(
      await this.db.execute(sql`
        with del as (
          delete from payment_proofs pp using payments p
          where p.id = pp.payment_id and p.status <> 'Pending' and p.created_at < ${cutoff.toISOString()}
          returning pp.gym_id
        ),
        counts as (select gym_id, count(*)::int as n from del group by gym_id),
        audit as (
          insert into audit_logs (gym_id, actor_user_id, action, entity_type, after)
          select gym_id, null, 'payment_proofs.pruned', 'payment_proof', jsonb_build_object('count', n, 'olderThanDays', ${days}::int)
          from counts returning gym_id
        )
        select coalesce(sum(n), 0)::int as total, count(*)::int as gyms from counts`),
    );
    return { deleted: Number(r?.total ?? 0), gyms: Number(r?.gyms ?? 0), olderThanDays: days };
  }

  /** Revenue figures for the dashboard — Approved payments only, by payment date (gym-local). */
  async revenue(t: Tenant) {
    const today = todayIn(t.timezone);
    const monthStart = `${today.slice(0, 7)}-01`;
    const [y, mo] = today.split('-').map(Number);
    const lastMonthStart = new Date(Date.UTC(y, mo - 2, 1)).toISOString().slice(0, 10);
    const sixAgo = new Date(Date.UTC(y, mo - 6, 1)).toISOString().slice(0, 10);
    const [r] = rows<Record<string, number>>(
      await this.db.execute(sql`select
        coalesce(sum(amount) filter (where status = 'Approved' and paid_at = ${today}), 0)::int as "today",
        coalesce(sum(amount) filter (where status = 'Approved' and paid_at >= ${monthStart}), 0)::int as "thisMonth",
        coalesce(sum(amount) filter (where status = 'Approved' and paid_at >= ${lastMonthStart} and paid_at < ${monthStart}), 0)::int as "lastMonth",
        count(*) filter (where status = 'Pending')::int as "pendingCount",
        coalesce(sum(amount) filter (where status = 'Pending'), 0)::int as "pendingAmount"
        from payments where gym_id = ${t.gymId}`),
    );
    const monthly = rows<{ month: string; amount: number }>(
      await this.db.execute(sql`select to_char(date_trunc('month', paid_at), 'YYYY-MM') as month, sum(amount)::int as amount
        from payments where gym_id = ${t.gymId} and status = 'Approved' and paid_at >= ${sixAgo}
        group by 1 order by 1`),
    );
    const series = Array.from({ length: 6 }, (_, i) => {
      const month = new Date(Date.UTC(y, mo - 6 + i, 1)).toISOString().slice(0, 7);
      return { month, amount: monthly.find((x) => x.month === month)?.amount ?? 0 };
    });
    return { ...r, monthly: series };
  }
}

/** Daily at 03:30 India time. Registered only when ScheduleModule is loaded (not in tests). */
@Injectable()
export class ProofPruneJob {
  private readonly log = new Logger('ProofPruneJob');
  constructor(private readonly payments: PaymentsService) {}

  @Cron('30 3 * * *', { name: 'prune-payment-proofs', timeZone: 'Asia/Kolkata' })
  async run() {
    try {
      const r = await this.payments.pruneOldProofs();
      this.log.log(`Deleted ${r.deleted} payment screenshot(s) older than ${r.olderThanDays} days across ${r.gyms} gym(s)`);
    } catch (e) {
      this.log.error(`Pruning payment screenshots failed: ${(e as Error).message}`);
    }
  }
}
