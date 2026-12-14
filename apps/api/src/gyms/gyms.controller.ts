import { Body, ConflictException, Controller, ForbiddenException, Get, Injectable, Patch, Post } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentTenant, CurrentUser, Roles, type Tenant } from '../common/auth-context.js';
import { isListedOwner, ownerListActive } from '../common/owners.js';
import { todayIn } from '../common/dates.js';
import { normalizeIndianMobile } from '../common/phone.js';
import type { Db } from '../db/db.js';
import { gymUsers, gyms, membershipPlans, users, type User } from '../db/schema.js';

const timezones = new Set(Intl.supportedValuesOf('timeZone'));
const phone = z.string().transform((v, ctx) => {
  const n = normalizeIndianMobile(v);
  if (!n) ctx.addIssue({ code: 'custom', message: 'Enter a valid 10-digit Indian mobile number' });
  return n ?? '';
});

const createGymSchema = z.object({
  name: z.string().trim().min(2).max(80),
  contactPhone: phone.optional(),
  address: z.string().trim().max(200).optional(),
  timezone: z.string().refine((t) => timezones.has(t), 'Unknown timezone').default('Asia/Kolkata'),
  ownerName: z.string().trim().min(2).max(80).optional(),
  /** Seeds the default plans (Monthly / Quarterly / Half-Yearly / Yearly) so the owner can start immediately. */
  seedDefaultPlans: z.boolean().default(true),
});
const updateGymSchema = createGymSchema.omit({ seedDefaultPlans: true, ownerName: true }).partial();

const DEFAULT_PLANS = [
  { name: 'Monthly', durationValue: 1, durationUnit: 'months' as const, feeAmount: 1000, description: 'Full gym floor access.' },
  { name: 'Quarterly', durationValue: 3, durationUnit: 'months' as const, feeAmount: 2500, description: 'Three months, better value.' },
  { name: 'Half-Yearly', durationValue: 6, durationUnit: 'months' as const, feeAmount: 5000, description: 'Six months of full access.' },
  { name: 'Yearly', durationValue: 12, durationUnit: 'months' as const, feeAmount: 10000, description: 'Best for committed members.' },
];

const view = (g: typeof gyms.$inferSelect) => ({
  id: g.id, name: g.name, timezone: g.timezone, currency: g.currency, contactPhone: g.contactPhone, address: g.address, status: g.status,
  today: todayIn(g.timezone),
});

const NOT_OWNER = "This account isn't allowed to create a gym. Members: sign in from the member login and use your invite code.";

@Injectable()
export class GymsService {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly audit: AuditService) {}

  async create(user: User, input: z.infer<typeof createGymSchema>) {
    if (ownerListActive()) {
      if (!isListedOwner(user)) throw new ForbiddenException(NOT_OWNER);
      // One gym per server: if it already exists, a listed owner simply joins it.
      const [existing] = await this.db.select().from(gyms).orderBy(asc(gyms.createdAt)).limit(1);
      if (existing) {
        await this.db.insert(gymUsers).values({ gymId: existing.id, userId: user.id, role: 'owner' })
          .onConflictDoUpdate({ target: [gymUsers.gymId, gymUsers.userId], set: { role: 'owner', status: 'Active', updatedAt: new Date() } });
        return view(existing);
      }
    } else if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException(NOT_OWNER);
    }
    try {
      return await this.createTx(user, input);
    } catch (e) {
      const err = e as { code?: string; cause?: { code?: string } };
      if ((err.code ?? err.cause?.code) === '23505') throw new ConflictException('You already own a gym workspace');
      throw e;
    }
  }

  private async createTx(user: User, input: z.infer<typeof createGymSchema>) {
    // MVP: one owned gym per account (schema already supports more).
    const owned = await this.db.select().from(gymUsers).where(and(eq(gymUsers.userId, user.id), eq(gymUsers.role, 'owner'))).limit(1);
    if (owned.length) throw new ConflictException('You already own a gym workspace');

    return this.db.transaction(async (tx) => {
      const [gym] = await tx.insert(gyms).values({ name: input.name, contactPhone: input.contactPhone ?? user.phone, address: input.address, timezone: input.timezone }).returning();
      await tx.insert(gymUsers).values({ gymId: gym.id, userId: user.id, role: 'owner' });
      if (input.ownerName) await tx.update(users).set({ name: input.ownerName, updatedAt: new Date() }).where(eq(users.id, user.id));
      if (input.seedDefaultPlans) await tx.insert(membershipPlans).values(DEFAULT_PLANS.map((p) => ({ ...p, gymId: gym.id })));
      await this.audit.record({ gymId: gym.id, actorUserId: user.id, action: 'gym.created', entityType: 'gym', entityId: gym.id, after: view(gym) }, tx as unknown as Db);
      return view(gym);
    });
  }

  async current(t: Tenant) {
    const [g] = await this.db.select().from(gyms).where(eq(gyms.id, t.gymId));
    return { ...view(g), role: t.role };
  }

  async update(t: Tenant, input: z.infer<typeof updateGymSchema>) {
    return this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(gyms).where(eq(gyms.id, t.gymId));
      const [g] = await tx.update(gyms).set({ ...input, updatedAt: new Date() }).where(eq(gyms.id, t.gymId)).returning();
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'gym.updated', entityType: 'gym', entityId: g.id, before: view(before), after: view(g) }, tx as unknown as Db);
      return view(g);
    });
  }
}

@ApiTags('gyms')
@ApiBearerAuth()
@Controller('gyms')
export class GymsController {
  constructor(private readonly gyms: GymsService) {}

  /** Any signed-in user can create their gym workspace and becomes its owner. */
  @Post()
  create(@CurrentUser() user: User, @Body({ schema: createGymSchema }) body: z.infer<typeof createGymSchema>) {
    return this.gyms.create(user, body);
  }

  @Get('current')
  @Roles('owner', 'member')
  current(@CurrentTenant() t: Tenant) {
    return this.gyms.current(t);
  }

  @Patch('current')
  @Roles('owner')
  update(@CurrentTenant() t: Tenant, @Body({ schema: updateGymSchema }) body: z.infer<typeof updateGymSchema>) {
    return this.gyms.update(t, body);
  }
}
