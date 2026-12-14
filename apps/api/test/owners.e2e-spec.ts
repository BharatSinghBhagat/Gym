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

const OWNER_1 = 'own-1||shribharat0@example.com';
const OWNER_2 = 'own-2||karan@example.com';
const STRANGER = 'own-x||stranger@example.com';

let app: INestApplication;
let pg: PGlite;
const api = () => request(app.getHttpServer());
const as = (token: string) => ({ Authorization: `Bearer ${token}` });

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
}, 60_000);

afterAll(async () => {
  delete process.env.OWNER_EMAILS;
  process.env.NODE_ENV = 'test';
  await app?.close();
  await pg?.close().catch(() => undefined);
});

describe('OWNER_EMAILS: one gym, listed owners only', () => {
  it('production with no list: nobody can create a gym', async () => {
    process.env.NODE_ENV = 'production';
    const me = await api().post('/api/auth/complete').set(as(STRANGER)).send({}).expect(200);
    expect(me.body.canCreateGym).toBe(false);
    await api().post('/api/gyms').set(as(STRANGER)).send({ name: 'Nope' }).expect(403);
  });

  it('a stranger cannot create a gym; the listed owner can', async () => {
    process.env.OWNER_EMAILS = 'Shribharat0@example.com';
    await api().post('/api/gyms').set(as(STRANGER)).send({ name: 'Stranger gym' }).expect(403);
    const me = await api().post('/api/auth/complete').set(as(OWNER_1)).send({}).expect(200);
    expect(me.body.canCreateGym).toBe(true);
    await api().post('/api/gyms').set(as(OWNER_1)).send({ name: 'Alpha Fitness Club' }).expect(201);
    const after = await api().get('/api/me').set(as(OWNER_1)).expect(200);
    expect(after.body.canCreateGym).toBe(false);
    expect(after.body.gyms).toEqual([expect.objectContaining({ name: 'Alpha Fitness Club', role: 'owner' })]);
  });

  it('an owner added to the list later joins the SAME gym on sign-in (no second gym)', async () => {
    process.env.OWNER_EMAILS = 'shribharat0@example.com, karan@example.com';
    const me = await api().post('/api/auth/complete').set(as(OWNER_2)).send({}).expect(200);
    expect(me.body.gyms).toEqual([expect.objectContaining({ name: 'Alpha Fitness Club', role: 'owner' })]);
    expect(me.body.canCreateGym).toBe(false);
    await api().get('/api/members').set(as(OWNER_2)).expect(200);
    // trying to create a gym just returns the existing one
    const g = await api().post('/api/gyms').set(as(OWNER_2)).send({ name: 'Second gym' }).expect(201);
    expect(g.body.name).toBe('Alpha Fitness Club');
  });

  it('removing an email from the list removes owner access immediately', async () => {
    process.env.OWNER_EMAILS = 'shribharat0@example.com';
    await api().get('/api/members').set(as(OWNER_2)).expect(403);
    const me = await api().get('/api/me').set(as(OWNER_2)).expect(200);
    expect(me.body.gyms).toEqual([]);
    await api().get('/api/members').set(as(OWNER_1)).expect(200);
  });
});
