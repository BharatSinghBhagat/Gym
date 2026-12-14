import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import request from 'supertest';
import type { VerifiedIdentity } from '../src/common/auth-context.js';
import { addDays, todayIn } from '../src/common/dates.js';

process.env.DATABASE_URL ??= 'postgres://unused-in-tests';
process.env.FIREBASE_PROJECT_ID ??= 'test-project';

const { AppModule } = await import('../src/app.module.js');
const { TokenVerifier } = await import('../src/auth/token-verifier.js');
const { configureApp } = await import('../src/setup.js');

class FakeVerifier {
  async verify(token: string): Promise<VerifiedIdentity> {
    const [uid, phone] = token.split('|');
    if (!uid || uid === 'bad') throw new Error('invalid');
    return { uid, phone: phone || null, email: null, emailVerified: false, name: null, signInProvider: 'phone' };
  }
}

const OWNER_A = 'pay-owner-a|+919100000001';
const OWNER_B = 'pay-owner-b|+919100000002';
const MEMBER = 'pay-member|+919822222222';
const OTHER_MEMBER = 'pay-member-2|+919833333333';
const today = todayIn('Asia/Kolkata');

// Smallest valid PNG (1×1) padded past the "looks empty" check.
const png = Buffer.concat([
  Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a5f8b9c60000000049454e44ae426082', 'hex'),
  Buffer.alloc(64),
]);
const PROOF = `data:image/png;base64,${png.toString('base64')}`;

let app: INestApplication;
let pg: PGlite;
const api = () => request(app.getHttpServer());
const as = (token: string, gymId?: string) => ({ Authorization: `Bearer ${token}`, ...(gymId ? { 'X-Gym-Id': gymId } : {}) });

let gymA: string, gymB: string, monthly: string, quarterly: string, memberA: string, otherMemberA: string, memberB: string;

beforeAll(async () => {
  pg = new PGlite();
  const db = drizzle({ client: pg });
  await migrate(db, { migrationsFolder: './drizzle' });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getDrizzleToken()).useValue(db)
    .overrideProvider(TokenVerifier).useValue(new FakeVerifier())
    .compile();
  app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  for (const [token, name] of [[OWNER_A, 'Gym A'], [OWNER_B, 'Gym B']] as const) {
    await api().post('/api/auth/complete').set(as(token)).send({}).expect(200);
    const res = await api().post('/api/gyms').set(as(token)).send({ name }).expect(201);
    if (name === 'Gym A') gymA = res.body.id;
    else gymB = res.body.id;
  }
  const plans = (await api().get('/api/plans').set(as(OWNER_A)).expect(200)).body as { id: string; name: string }[];
  monthly = plans.find((p) => p.name === 'Monthly')!.id;
  quarterly = plans.find((p) => p.name === 'Quarterly')!.id;

  memberA = (await api().post('/api/members').set(as(OWNER_A)).send({ name: 'Nishant', phone: '9822222222', membership: { planId: monthly, startDate: today } }).expect(201)).body.id;
  otherMemberA = (await api().post('/api/members').set(as(OWNER_A)).send({ name: 'Divya', phone: '9833333333' }).expect(201)).body.id;
  memberB = (await api().post('/api/members').set(as(OWNER_B)).send({ name: 'At B', phone: '9844444444' }).expect(201)).body.id;
  await api().post('/api/auth/complete').set(as(MEMBER)).send({}).expect(200);
  await api().post('/api/auth/complete').set(as(OTHER_MEMBER)).send({}).expect(200);
}, 60_000);

afterAll(async () => {
  await app?.close();
  await pg?.close().catch(() => undefined);
});

describe('owner records a payment', () => {
  it('cash payment is saved as Approved and can renew in the same step', async () => {
    const res = await api().post('/api/payments').set(as(OWNER_A)).send({
      memberId: otherMemberA, amount: 2500, method: 'Cash', reference: 'IGNORED123', paidAt: today,
      renewal: { planId: quarterly, startDate: today, confirmed: true },
    }).expect(201);
    expect(res.body).toMatchObject({ status: 'Approved', source: 'owner', amount: 2500, reference: null, planName: 'Quarterly' });
    expect(res.body.membershipId).toBeTruthy();
    expect(res.body.current).toMatchObject({ planName: 'Quarterly', startDate: today });
  });

  it('renewal must be confirmed and must not overlap', async () => {
    await api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberA, amount: 1000, method: 'Cash', paidAt: today, renewal: { planId: monthly, startDate: today } }).expect(400);
    // memberA already holds a Monthly from today → overlapping renewal is refused, and no payment is left behind
    await api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberA, amount: 1000, method: 'Cash', paidAt: today, renewal: { planId: monthly, startDate: today, confirmed: true } }).expect(409);
    const list = await api().get(`/api/payments?memberId=${memberA}`).set(as(OWNER_A)).expect(200);
    expect(list.body.total).toBe(0);
  });


  it('validates date and amount', async () => {
    await api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberA, amount: 0, method: 'Cash', paidAt: today }).expect(400);
    await api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberA, amount: 1000, method: 'Cash', paidAt: addDays(today, 1) }).expect(400);
    await api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberA, amount: 1000, method: 'Cheque', paidAt: today }).expect(400);
  });

  it('without a renewal, a payment pays for the current period (once)', async () => {
    const first = await api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberA, amount: 1000, method: 'Cash', paidAt: today }).expect(201);
    expect(first.body.membershipId).toBe(first.body.current.id);
    const grid = await api().get('/api/members?search=Nishant').set(as(OWNER_A)).expect(200);
    expect(grid.body.items[0].paymentStatus).toBe('Paid');
    const second = await api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberA, amount: 500, method: 'Cash', paidAt: today }).expect(201);
    expect(second.body.membershipId).toBeNull(); // already paid → advance / part-payment stays unlinked
  });

  it("can't record against another gym's member", () =>
    api().post('/api/payments').set(as(OWNER_A)).send({ memberId: memberB, amount: 1000, method: 'Cash', paidAt: today }).expect(404));
});

describe('member submits a UPI screenshot', () => {
  let pendingId: string;

  it('requires a real image', async () => {
    await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, paidAt: today }).expect(400);
    await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, paidAt: today, proof: `data:image/png;base64,${Buffer.alloc(200, 1).toString('base64')}` }).expect(400);
  });

  it('creates a Pending payment for the signed-in member only', async () => {
    const res = await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, reference: ' 4123 5678 9012 ', paidAt: today, planId: monthly, proof: PROOF, memberId: otherMemberA }).expect(201);
    pendingId = res.body.id;
    expect(res.body).toMatchObject({ status: 'Pending', source: 'member', memberId: memberA, reference: '412356789012', hasProof: true, planName: 'Monthly' });
  });

  it('the same UPI reference cannot be used twice', () =>
    api().post('/api/me/payments').set(as(OTHER_MEMBER, gymA)).send({ amount: 1000, reference: '412356789012', paidAt: today, proof: PROOF }).expect(409));

  it('the member sees their own payments and screenshot; nobody else does', async () => {
    const mine = await api().get('/api/me/payments').set(as(MEMBER, gymA)).expect(200);
    expect(mine.body.map((p: { id: string }) => p.id)).toContain(pendingId);
    const img = await api().get(`/api/me/payments/${pendingId}/proof`).set(as(MEMBER, gymA)).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.headers['cache-control']).toContain('no-store');

    await api().get(`/api/me/payments/${pendingId}/proof`).set(as(OTHER_MEMBER, gymA)).expect(404);
    await api().get('/api/payments').set(as(MEMBER, gymA)).expect(403);
    await api().get(`/api/payments/${pendingId}`).set(as(OWNER_B)).expect(404);
    await api().get(`/api/payments/${pendingId}/proof`).set(as(OWNER_B)).expect(404);
    await api().post(`/api/payments/${pendingId}/approve`).set(as(OWNER_B)).send({}).expect(404);
  });

  it('shows in the owner inbox, the member grid and the dashboard', async () => {
    const list = await api().get('/api/payments?status=Pending').set(as(OWNER_A)).expect(200);
    expect(list.body.counts).toMatchObject({ Pending: 1, Approved: 3 });
    expect(list.body.items[0]).toMatchObject({ id: pendingId, memberName: 'Nishant' });
    const found = await api().get('/api/payments?search=41235678').set(as(OWNER_A)).expect(200);
    expect(found.body.total).toBe(1);
    const grid = await api().get('/api/members?search=Nishant').set(as(OWNER_A)).expect(200);
    expect(grid.body.items[0].paymentStatus).toBe('Pending');
    const dash = await api().get('/api/dashboard/summary').set(as(OWNER_A)).expect(200);
    expect(dash.body.revenue).toMatchObject({ pendingCount: 1, pendingAmount: 1000, thisMonth: 4000 });
  });

  it('owner approves with a renewal after the current period; approving twice is refused', async () => {
    const detail = await api().get(`/api/payments/${pendingId}`).set(as(OWNER_A)).expect(200);
    expect(detail.body.suggestedStart).toBe(addDays(detail.body.latest.endDate, 1));
    const res = await api().post(`/api/payments/${pendingId}/approve`).set(as(OWNER_A)).send({ renewal: { planId: monthly, startDate: detail.body.suggestedStart, confirmed: true } }).expect(200);
    expect(res.body).toMatchObject({ status: 'Approved', reviewedBy: 'Owner' });
    expect(res.body.membershipId).toBeTruthy();
    await api().post(`/api/payments/${pendingId}/approve`).set(as(OWNER_A)).send({}).expect(409);
    await api().post(`/api/payments/${pendingId}/reject`).set(as(OWNER_A)).send({ reason: 'nope' }).expect(409);

    const me = await api().get('/api/me/membership').set(as(MEMBER, gymA)).expect(200);
    expect(me.body.next).toMatchObject({ startDate: detail.body.suggestedStart });
    const dash = await api().get('/api/dashboard/summary').set(as(OWNER_A)).expect(200);
    expect(dash.body.revenue).toMatchObject({ pendingCount: 0, thisMonth: 5000, today: 5000 });
  });

  it('a failed renewal leaves the payment Pending', async () => {
    const p = (await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, paidAt: today, proof: PROOF }).expect(201)).body;
    await api().post(`/api/payments/${p.id}/approve`).set(as(OWNER_A)).send({ renewal: { planId: monthly, startDate: today, confirmed: true } }).expect(409);
    expect((await api().get(`/api/payments/${p.id}`).set(as(OWNER_A)).expect(200)).body.status).toBe('Pending');
  });

  it('reject needs a reason, which the member sees; the reference can then be reused', async () => {
    const p = (await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, reference: 'UTR99887766', paidAt: today, proof: PROOF }).expect(201)).body;
    await api().post(`/api/payments/${p.id}/reject`).set(as(OWNER_A)).send({}).expect(400);
    await api().post(`/api/payments/${p.id}/reject`).set(as(OWNER_A)).send({ reason: 'UTR not found in statement' }).expect(200);
    const mine = await api().get('/api/me/payments').set(as(MEMBER, gymA)).expect(200);
    expect(mine.body.find((x: { id: string }) => x.id === p.id)).toMatchObject({ status: 'Rejected', rejectionReason: 'UTR not found in statement' });
    expect(mine.body[0].reviewedBy).toBeUndefined();
    await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, reference: 'UTR99887766', paidAt: today, proof: PROOF }).expect(201);
  });

  it('limits a member to 3 pending submissions', async () => {
    // one Pending left from "failed renewal" + one from the resubmission above
    await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, paidAt: today, proof: PROOF }).expect(201);
    await api().post('/api/me/payments').set(as(MEMBER, gymA)).send({ amount: 1000, paidAt: today, proof: PROOF }).expect(409);
  });
});

describe('old screenshots are pruned (free-tier storage)', () => {
  it('deletes proofs of reviewed payments older than the retention window, keeps pending and recent ones', async () => {
    const { PaymentsService } = await import('../src/payments/payments.service.js');
    // Inserted directly (the member submit endpoint is rate-limited per IP and this file already used it a lot).
    const make = async (status: 'Approved' | 'Pending', ageDays: number) => {
      const { rows } = await pg.query<{ id: string }>(
        `insert into payments (gym_id, member_id, amount, method, paid_at, source, status, created_at)
         values ($1, $2, 1000, 'UPI', current_date, 'member', $3, now() - ($4 || ' days')::interval) returning id`,
        [gymA, otherMemberA, status, String(ageDays)],
      );
      await pg.query(`insert into payment_proofs (payment_id, gym_id, mime_type, size_bytes, data) values ($1, $2, 'image/png', $3, $4)`, [rows[0].id, gymA, png.length, png]);
      return rows[0].id;
    };
    const oldApproved = await make('Approved', 200);
    const oldPending = await make('Pending', 200);
    const recentApproved = await make('Approved', 10);

    const r = await app.get(PaymentsService).pruneOldProofs();
    expect(r).toMatchObject({ deleted: 1, gyms: 1, olderThanDays: 180 });

    const old = (await api().get(`/api/payments/${oldApproved}`).set(as(OWNER_A)).expect(200)).body;
    expect(old).toMatchObject({ status: 'Approved', amount: 1000, hasProof: false });
    await api().get(`/api/payments/${oldApproved}/proof`).set(as(OWNER_A)).expect(404);
    await api().get(`/api/payments/${oldPending}/proof`).set(as(OWNER_A)).expect(200);
    await api().get(`/api/payments/${recentApproved}/proof`).set(as(OWNER_A)).expect(200);

    const audit = await pg.query<{ after: { count: number } }>(`select after from audit_logs where action = 'payment_proofs.pruned' and gym_id = $1`, [gymA]);
    expect(audit.rows.map((x) => x.after.count)).toEqual([1]);
    expect((await app.get(PaymentsService).pruneOldProofs()).deleted).toBe(0); // idempotent
  });
});
