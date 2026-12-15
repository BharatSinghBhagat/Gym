import { PGlite } from '@electric-sql/pglite';
import type { INestApplication } from '@nestjs/common';
import { getDrizzleToken } from '@nestjs/drizzle';
import { Test } from '@nestjs/testing';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import request from 'supertest';
import type { VerifiedIdentity } from '../src/common/auth-context.js';

process.env.DATABASE_URL ??= 'postgres://unused-in-tests';
process.env.FIREBASE_PROJECT_ID ??= 'test-project';

const { AppModule } = await import('../src/app.module.js');
const { TokenVerifier } = await import('../src/auth/token-verifier.js');
const { configureApp } = await import('../src/setup.js');

class FakeVerifier {
  async verify(token: string): Promise<VerifiedIdentity> {
    const [uid, phone, email] = token.split('|');
    if (!uid || uid === 'bad') throw new Error('invalid');
    return { uid, phone: phone || null, email: email || null, emailVerified: !!email, name: null, signInProvider: phone ? 'phone' : 'google.com' };
  }
}

const OWNER = 'inv-owner||karan@example.com';
const OWNER_B = 'inv-owner-b||b@example.com';
const GOOGLE_MEMBER = 'inv-google-1||divya@example.com';
const GOOGLE_OTHER = 'inv-google-2||anam@example.com';

let app: INestApplication;
let pg: PGlite;
const api = () => request(app.getHttpServer());
const as = (token: string, gymId?: string) => ({ Authorization: `Bearer ${token}`, ...(gymId ? { 'X-Gym-Id': gymId } : {}) });
let gym: string, memberId: string, code: string;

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
  for (const t of [OWNER, OWNER_B, GOOGLE_MEMBER, GOOGLE_OTHER]) await api().post('/api/auth/complete').set(as(t)).send({}).expect(200);
  gym = (await api().post('/api/gyms').set(as(OWNER)).send({ name: 'Alpha' }).expect(201)).body.id;
  await api().post('/api/gyms').set(as(OWNER_B)).send({ name: 'Other gym' }).expect(201);
}, 60_000);

afterAll(async () => {
  await app?.close();
  await pg?.close().catch(() => undefined);
});

describe('Google sign-in with invite codes', () => {
  it('adding a member returns a one-time invite code (shown once)', async () => {
    const res = await api().post('/api/members').set(as(OWNER)).send({ name: 'Divya', phone: '9876500001' }).expect(201);
    memberId = res.body.id;
    expect(res.body.invite.code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(res.body.inviteExpiresAt).toBeTruthy();
    code = res.body.invite.code;
    const detail = await api().get(`/api/members/${memberId}`).set(as(OWNER)).expect(200);
    expect(detail.body.invite).toBeUndefined();
    expect(JSON.stringify(detail.body)).not.toContain(code);
  });

  it('a Google user without a code has no gym', async () => {
    await api().get('/api/me/membership').set(as(GOOGLE_MEMBER)).expect(403);
  });

  it('rejects wrong codes; only the owner of the gym can issue them', async () => {
    await api().post('/api/auth/claim-invite').set(as(GOOGLE_MEMBER)).send({ code: 'AAAA-BBBB' }).expect(400);
    await api().post(`/api/members/${memberId}/invite`).set(as(OWNER_B)).expect(404);
    await api().post(`/api/members/${memberId}/invite`).set(as(GOOGLE_MEMBER)).expect(403);
  });

  it('the owner cannot claim their own member invite', () =>
    api().post('/api/auth/claim-invite').set(as(OWNER)).send({ code }).expect(409));

  it('re-issuing replaces the old code', async () => {
    const fresh = (await api().post(`/api/members/${memberId}/invite`).set(as(OWNER)).expect(200)).body;
    await api().post('/api/auth/claim-invite').set(as(GOOGLE_MEMBER)).send({ code }).expect(400);
    code = fresh.code;
  });

  it('a valid code links the Google account (any spacing / case), then it is used up', async () => {
    const res = await api().post('/api/auth/claim-invite').set(as(GOOGLE_MEMBER)).send({ code: ` ${code.toLowerCase().replace('-', ' ')} ` }).expect(200);
    expect(res.body.gym).toMatchObject({ id: gym, name: 'Alpha' });
    expect(res.body.me.gyms).toEqual([expect.objectContaining({ id: gym, role: 'member' })]);
    const me = await api().get('/api/me/membership').set(as(GOOGLE_MEMBER)).expect(200);
    expect(me.body.member).toMatchObject({ id: memberId, linked: true });
    await api().post('/api/auth/claim-invite').set(as(GOOGLE_OTHER)).send({ code }).expect(400);
    await api().post(`/api/members/${memberId}/invite`).set(as(OWNER)).expect(409);
  });

  it('owner can reset a member login: old Google account loses access, a new one links with the new code', async () => {
    await api().post(`/api/members/${memberId}/reset-login`).set(as(OWNER_B)).expect(404); // other gym
    await api().post(`/api/members/${memberId}/reset-login`).set(as(GOOGLE_MEMBER)).expect(403); // members can't
    const fresh = (await api().post(`/api/members/${memberId}/reset-login`).set(as(OWNER)).expect(200)).body;
    expect(fresh.code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    await api().get('/api/me/membership').set(as(GOOGLE_MEMBER)).expect(403);
    expect((await api().get('/api/me').set(as(GOOGLE_MEMBER)).expect(200)).body.gyms).toEqual([]);
    const detail = (await api().get(`/api/members/${memberId}`).set(as(OWNER)).expect(200)).body;
    expect(detail).toMatchObject({ linked: false, status: 'Invited' });
    expect(detail.inviteExpiresAt).toBeTruthy();
    await api().post('/api/auth/claim-invite').set(as(GOOGLE_OTHER)).send({ code: fresh.code }).expect(200);
    expect((await api().get('/api/me/membership').set(as(GOOGLE_OTHER)).expect(200)).body.member.id).toBe(memberId);
    // not linked → reset is refused (use "send invite" instead)
    const lone = (await api().post('/api/members').set(as(OWNER)).send({ name: 'Lone', phone: '9876500009' }).expect(201)).body;
    await api().post(`/api/members/${lone.id}/reset-login`).set(as(OWNER)).expect(400);
  });

  it('one Google account links to only one member per gym', async () => {
    const second = (await api().post('/api/members').set(as(OWNER)).send({ name: 'Second', phone: '9876500002' }).expect(201)).body;
    // GOOGLE_OTHER is linked to the first member since the reset test above
    await api().post('/api/auth/claim-invite').set(as(GOOGLE_OTHER)).send({ code: second.invite.code }).expect(409);
  });

  it('expired codes do not work', async () => {
    const m = (await api().post('/api/members').set(as(OWNER)).send({ name: 'Late', phone: '9876500003' }).expect(201)).body;
    await pg.query(`update members set invite_expires_at = now() - interval '1 minute' where id = $1`, [m.id]);
    await api().post('/api/auth/claim-invite').set(as(GOOGLE_OTHER)).send({ code: m.invite.code }).expect(400);
  });

  it('a deactivated member cannot be invited or claimed', async () => {
    const m = (await api().post('/api/members').set(as(OWNER)).send({ name: 'Gone', phone: '9876500004' }).expect(201)).body;
    await api().patch(`/api/members/${m.id}/status`).set(as(OWNER)).send({ status: 'Deactivated' }).expect(200);
    await api().post('/api/auth/claim-invite').set(as(GOOGLE_OTHER)).send({ code: m.invite.code }).expect(400);
    await api().post(`/api/members/${m.id}/invite`).set(as(OWNER)).expect(400);
  });
});
