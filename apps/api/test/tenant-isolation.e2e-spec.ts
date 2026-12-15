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

/** Test tokens look like "uid|+91XXXXXXXXXX|email|verified" — no Firebase involved. */
class FakeVerifier {
  async verify(token: string): Promise<VerifiedIdentity> {
    const [uid, phone, email, verified] = token.split('|');
    if (!uid || uid === 'bad') throw new Error('invalid');
    return { uid, phone: phone || null, email: email || null, emailVerified: verified === '1', name: null, signInProvider: phone ? 'phone' : 'google.com' };
  }
}

const OWNER_A = 'owner-a|+919000000001';
const OWNER_B = 'owner-b|+919000000002';
const MEMBER_PHONE = '9811111111';
const MEMBER = `member-x|+91${MEMBER_PHONE}`;
const today = todayIn('Asia/Kolkata');

let app: INestApplication;
let pg: PGlite;
const api = () => request(app.getHttpServer());
const as = (token: string, gymId?: string) => {
  const h: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (gymId) h['X-Gym-Id'] = gymId;
  return h;
};

let gymA: string, gymB: string, planA: string, planB: string, memberA: string;

beforeAll(async () => {
  pg = new PGlite();
  const db = drizzle({ client: pg });
  await migrate(db, { migrationsFolder: './drizzle' });

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getDrizzleToken())
    .useValue(db)
    .overrideProvider(TokenVerifier)
    .useValue(new FakeVerifier())
    .compile();
  app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  // Two independent gyms with their own owners
  for (const [token, name] of [[OWNER_A, 'Gym A'], [OWNER_B, 'Gym B']] as const) {
    await api().post('/api/auth/complete').set(as(token)).send({}).expect(200);
    const res = await api().post('/api/gyms').set(as(token)).send({ name }).expect(201);
    if (name === 'Gym A') gymA = res.body.id;
    else gymB = res.body.id;
  }
  planA = (await api().get('/api/plans').set(as(OWNER_A)).expect(200)).body.find((p: { name: string }) => p.name === 'Monthly').id;
  planB = (await api().get('/api/plans').set(as(OWNER_B)).expect(200)).body[0].id;
}, 60_000);

afterAll(async () => {
  await app?.close();
  await pg?.close().catch(() => undefined);
});

describe('authentication', () => {
  it('public health check', () => api().get('/api/health').expect(200));
  it('rejects missing token', () => api().get('/api/me').expect(401));
  it('rejects an invalid token', () => api().get('/api/me').set(as('bad')).expect(401));
  it('requires sign-up completion before tenant routes', () => api().get('/api/plans').set(as('stranger|+919999999999')).expect(401));
  it('a signed-in user with no gym role is forbidden from owner routes', async () => {
    await api().post('/api/auth/complete').set(as('nobody|+919888888888')).send({}).expect(200);
    await api().get('/api/members').set(as('nobody|+919888888888')).expect(403);
  });
  it('an owner cannot create a second gym (MVP)', () => api().post('/api/gyms').set(as(OWNER_A)).send({ name: 'Another' }).expect(409));
});

describe('members + validation', () => {
  it('owner A adds a member with a plan; end date is inclusive', async () => {
    const res = await api()
      .post('/api/members')
      .set(as(OWNER_A))
      .send({ name: 'Rohan Sharma', phone: MEMBER_PHONE, whatsappOptIn: true, membership: { planId: planA, startDate: '2026-03-01' } })
      .expect(201);
    memberA = res.body.id;
    expect(res.body.phone).toBe(`+91${MEMBER_PHONE}`);
    expect(res.body.status).toBe('Invited');
    expect(res.body.memberships[0]).toMatchObject({ startDate: '2026-03-01', endDate: '2026-03-31', planName: 'Monthly', fee: 1000 });
  });

  it('rejects a duplicate mobile in the same gym (any format)', () =>
    api().post('/api/members').set(as(OWNER_A)).send({ name: 'Dup', phone: `+91 ${MEMBER_PHONE.slice(0, 5)} ${MEMBER_PHONE.slice(5)}` }).expect(409));

  it('allows the same mobile in a different gym', () =>
    api().post('/api/members').set(as(OWNER_B)).send({ name: 'Rohan at B', phone: MEMBER_PHONE, membership: { planId: planB, startDate: today } }).expect(201));

  it('validates input', async () => {
    const res = await api().post('/api/members').set(as(OWNER_A)).send({ name: 'X', phone: '12345' }).expect(400);
    expect(res.body.message.join(' ')).toMatch(/mobile/i);
    await api().post('/api/members').set(as(OWNER_A)).send({ name: 'Valid Name', phone: '9822222222', membership: { planId: planA, startDate: '2026-02-30' } }).expect(400);
    await api().get('/api/members?limit=7').set(as(OWNER_A)).expect(400);
  });
});

describe('tenant isolation (two gyms)', () => {
  it("owner B cannot read, edit, renew or deactivate gym A's member", async () => {
    await api().get(`/api/members/${memberA}`).set(as(OWNER_B)).expect(404);
    await api().patch(`/api/members/${memberA}`).set(as(OWNER_B)).send({ name: 'Hacked' }).expect(404);
    await api().patch(`/api/members/${memberA}/status`).set(as(OWNER_B)).send({ status: 'Deactivated' }).expect(404);
    await api().post(`/api/members/${memberA}/memberships`).set(as(OWNER_B)).send({ planId: planB, startDate: today, confirmed: true }).expect(404);
    const a = await api().get(`/api/members/${memberA}`).set(as(OWNER_A)).expect(200);
    expect(a.body.name).toBe('Rohan Sharma');
  });

  it("owner B cannot use gym A's plan, even for B's own member", async () => {
    const list = await api().get('/api/members').set(as(OWNER_B)).expect(200);
    const bMember = list.body.items[0].id;
    await api().post(`/api/members/${bMember}/memberships`).set(as(OWNER_B)).send({ planId: planA, startDate: addDays(today, 400), confirmed: true }).expect(404);
    await api().patch(`/api/plans/${planA}`).set(as(OWNER_B)).send({ name: 'Pwned', durationValue: 1, durationUnit: 'months', fee: 1 }).expect(404);
  });

  it("lists only the caller's own gym", async () => {
    const b = await api().get('/api/members').set(as(OWNER_B)).expect(200);
    expect(b.body.items.map((m: { name: string }) => m.name)).toEqual(['Rohan at B']);
  });

  it('a client-supplied X-Gym-Id cannot grant access to another gym', async () => {
    await api().get('/api/members').set(as(OWNER_B, gymA)).expect(403);
    await api().get('/api/gyms/current').set(as(OWNER_B, gymA)).expect(403);
  });
});

describe('member accounts', () => {
  it('a Google-only sign-in never links member records by email', async () => {
    await api().patch(`/api/members/${memberA}`).set(as(OWNER_A)).send({ email: 'rohan@example.com' }).expect(200);
    const res = await api().post('/api/auth/complete').set(as('google-x||rohan@example.com|1')).send({}).expect(200);
    expect(res.body.gyms).toEqual([]);
  });

  it('a verified phone sign-in links the member in every gym that added that number', async () => {
    const res = await api().post('/api/auth/complete').set(as(MEMBER)).send({}).expect(200);
    expect(res.body.gyms.map((g: { id: string }) => g.id).sort()).toEqual([gymA, gymB].sort());
    expect(res.body.gyms.every((g: { role: string }) => g.role === 'member')).toBe(true);
  });

  it('a member sees only their own record and cannot reach owner routes', async () => {
    const me = await api().get('/api/me/membership').set(as(MEMBER, gymA)).expect(200);
    expect(me.body.member.id).toBe(memberA);
    expect(me.body.member.status).toBe('Active');
    expect(me.body.memberships).toHaveLength(1);
    await api().get('/api/members').set(as(MEMBER, gymA)).expect(403);
    await api().get(`/api/members/${memberA}`).set(as(MEMBER, gymA)).expect(403);
    await api().post('/api/plans').set(as(MEMBER, gymA)).send({ name: 'Free', durationValue: 1, durationUnit: 'months', fee: 1 }).expect(403);
    const plans = await api().get('/api/plans').set(as(MEMBER, gymA)).expect(200);
    expect(plans.body.every((p: { active: boolean }) => p.active)).toBe(true);
  });

  it('a member can update permitted profile fields (and consent is timestamped)', async () => {
    const res = await api().patch('/api/me/profile').set(as(MEMBER, gymA)).send({ whatsappOptIn: false }).expect(200);
    expect(res.body.whatsappOptIn).toBe(false);
    expect(res.body.consentSource).toBe('member_self:opt_out');
  });

  it('deactivation removes portal access but keeps history', async () => {
    await api().patch(`/api/members/${memberA}/status`).set(as(OWNER_A)).send({ status: 'Deactivated' }).expect(200);
    await api().get('/api/me/membership').set(as(MEMBER, gymA)).expect(403);
    const detail = await api().get(`/api/members/${memberA}`).set(as(OWNER_A)).expect(200);
    expect(detail.body.memberships).toHaveLength(1);
    await api().patch(`/api/members/${memberA}/status`).set(as(OWNER_A)).send({ status: 'Active' }).expect(200);
    await api().get('/api/me/membership').set(as(MEMBER, gymA)).expect(200);
  });
});

describe('plans and memberships', () => {
  it('editing a plan does not change existing memberships (snapshot)', async () => {
    await api().patch(`/api/plans/${planA}`).set(as(OWNER_A)).send({ name: 'Monthly', durationValue: 1, durationUnit: 'months', fee: 1500 }).expect(200);
    const detail = await api().get(`/api/members/${memberA}`).set(as(OWNER_A)).expect(200);
    expect(detail.body.memberships[0].fee).toBe(1000);
  });

  it('renewal requires explicit confirmation and rejects overlapping dates', async () => {
    await api().post(`/api/members/${memberA}/memberships`).set(as(OWNER_A)).send({ planId: planA, startDate: '2026-04-01' }).expect(400);
    await api().post(`/api/members/${memberA}/memberships`).set(as(OWNER_A)).send({ planId: planA, startDate: '2026-03-15', confirmed: true }).expect(409);
    const ok = await api().post(`/api/members/${memberA}/memberships`).set(as(OWNER_A)).send({ planId: planA, startDate: '2026-04-01', customDays: 45, confirmed: true }).expect(201);
    expect(ok.body).toMatchObject({ startDate: '2026-04-01', endDate: '2026-05-15', fee: 1500, durationUnit: 'days', durationValue: 45 });
  });

  it('inactive plans cannot be assigned', async () => {
    await api().patch(`/api/plans/${planA}/status`).set(as(OWNER_A)).send({ active: false }).expect(200);
    await api().post(`/api/members/${memberA}/memberships`).set(as(OWNER_A)).send({ planId: planA, startDate: '2027-01-01', confirmed: true }).expect(400);
    await api().patch(`/api/plans/${planA}/status`).set(as(OWNER_A)).send({ active: true }).expect(200);
  });
});

describe('member grid (server-side search / filter / sort / paginate)', () => {
  beforeAll(async () => {
    const yearly = (await api().get('/api/plans').set(as(OWNER_A))).body.find((p: { name: string }) => p.name === 'Yearly').id;
    for (let i = 0; i < 12; i++) {
      await api()
        .post('/api/members')
        .set(as(OWNER_A))
        .send({ name: `Grid Member ${String(i).padStart(2, '0')}`, phone: `97000000${String(i).padStart(2, '0')}`, membership: { planId: i < 4 ? planA : yearly, startDate: i < 4 ? addDays(today, -60) : addDays(today, -5) } })
        .expect(201);
    }
  });

  it('paginates with a stable total', async () => {
    const p1 = await api().get('/api/members?limit=10&page=1').set(as(OWNER_A)).expect(200);
    const p2 = await api().get('/api/members?limit=10&page=2').set(as(OWNER_A)).expect(200);
    expect(p1.body.total).toBe(13);
    expect(p1.body.items).toHaveLength(10);
    expect(p2.body.items).toHaveLength(3);
    const p9 = await api().get('/api/members?limit=10&page=9').set(as(OWNER_A)).expect(200);
    expect(p9.body).toMatchObject({ total: 13, items: [] });
  });

  it('combines filters, search and sort', async () => {
    const expired = await api().get('/api/members?membershipStatus=Expired').set(as(OWNER_A)).expect(200);
    expect(expired.body.total).toBe(5); // 4 grid members (ended 31 days ago) + Rohan (last period ended 15 May 2026)
    const search = await api().get('/api/members?search=grid%20member%2001').set(as(OWNER_A)).expect(200);
    expect(search.body.items.map((m: { name: string }) => m.name)).toEqual(['Grid Member 01']);
    const byPhone = await api().get('/api/members?search=9700000011').set(as(OWNER_A)).expect(200);
    expect(byPhone.body.items[0].name).toBe('Grid Member 11');
    const sorted = await api().get('/api/members?sort=-name&membershipStatus=Active&limit=25').set(as(OWNER_A)).expect(200);
    expect(sorted.body.items[0].name).toBe('Grid Member 11');
    expect(sorted.body.items.every((m: { membershipStatus: string }) => m.membershipStatus === 'Active')).toBe(true);
    const wildcard = await api().get('/api/members?search=%25').set(as(OWNER_A)).expect(200);
    expect(wildcard.body.total).toBe(0); // "%" is matched literally, not as a wildcard
  });

  it('dashboard summary counts only this gym', async () => {
    const a = await api().get('/api/dashboard/summary').set(as(OWNER_A)).expect(200);
    expect(a.body.totalMembers).toBe(13);
    const b = await api().get('/api/dashboard/summary').set(as(OWNER_B)).expect(200);
    expect(b.body.totalMembers).toBe(1);
    expect(b.body.activeMemberships).toBe(1);
  });
});

// Last: creates an extra member, so it must run after the count-based grid tests.
describe('WhatsApp number (owner-only)', () => {
  it('only the owner can change the WhatsApp number; duplicates are refused', async () => {
    // member tries to change their own number → ignored
    await api().patch('/api/me/profile').set(as(MEMBER, gymA)).send({ phone: '9000000099' }).expect(200);
    let d = await api().get(`/api/members/${memberA}`).set(as(OWNER_A)).expect(200);
    expect(d.body.phone).toBe(`+91${MEMBER_PHONE}`);
    // owner changes it (any format) and back
    await api().patch(`/api/members/${memberA}`).set(as(OWNER_A)).send({ phone: '+91 90000 00099' }).expect(200);
    d = await api().get(`/api/members/${memberA}`).set(as(OWNER_A)).expect(200);
    expect(d.body.phone).toBe('+919000000099');
    await api().patch(`/api/members/${memberA}`).set(as(OWNER_A)).send({ phone: 'abc' }).expect(400);
    // member login is unaffected by the number change
    await api().get('/api/me/membership').set(as(MEMBER, gymA)).expect(200);
    await api().patch(`/api/members/${memberA}`).set(as(OWNER_A)).send({ phone: MEMBER_PHONE }).expect(200);
    // duplicate within the gym
    const other = (await api().post('/api/members').set(as(OWNER_A)).send({ name: 'Dup Check', phone: '9000000098' }).expect(201)).body;
    await api().patch(`/api/members/${other.id}`).set(as(OWNER_A)).send({ phone: MEMBER_PHONE }).expect(409);
  });
});
