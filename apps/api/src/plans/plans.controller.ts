import { Body, ConflictException, Controller, Get, Injectable, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService } from '../audit/audit.service.js';
import { CurrentTenant, Roles, type Tenant } from '../common/auth-context.js';
import { todayIn } from '../common/dates.js';
import type { Db } from '../db/db.js';
import { membershipPlans, memberships } from '../db/schema.js';

const planSchema = z.object({
  name: z.string().trim().min(2).max(60),
  durationValue: z.number().int().min(1).max(1000),
  durationUnit: z.enum(['days', 'months']),
  fee: z.number().int().min(1).max(10_000_000),
  description: z.string().trim().max(300).nullish(),
});
const statusSchema = z.object({ active: z.boolean() });
const uuidParam = z.uuid();

type Plan = typeof membershipPlans.$inferSelect;
const view = (p: Plan, activeMemberships = 0) => ({
  id: p.id, name: p.name, durationValue: p.durationValue, durationUnit: p.durationUnit, fee: p.feeAmount,
  description: p.description, active: p.active, activeMemberships,
});

const isUniqueViolation = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return (err.code ?? err.cause?.code) === '23505';
};

@Injectable()
export class PlansService {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly audit: AuditService) {}

  async list(t: Tenant) {
    const today = todayIn(t.timezone);
    const active = sql<number>`(select count(*)::int from ${memberships} m where m.gym_id = ${membershipPlans.gymId} and m.plan_id = ${membershipPlans.id} and m.start_date <= ${today} and m.end_date >= ${today})`;
    const rows = await this.db
      .select({ plan: membershipPlans, activeMemberships: active })
      .from(membershipPlans)
      .where(and(eq(membershipPlans.gymId, t.gymId), t.role === 'member' ? eq(membershipPlans.active, true) : undefined))
      .orderBy(asc(membershipPlans.feeAmount));
    return rows.map((r) => view(r.plan, t.role === 'owner' ? r.activeMemberships : 0));
  }

  private async get(t: Tenant, id: string, db: Db = this.db) {
    const [p] = await db.select().from(membershipPlans).where(and(eq(membershipPlans.gymId, t.gymId), eq(membershipPlans.id, id)));
    if (!p) throw new NotFoundException('Plan not found'); // also what another gym's plan id returns
    return p;
  }

  async create(t: Tenant, input: z.infer<typeof planSchema>) {
    try {
      return await this.db.transaction(async (tx) => {
        const [p] = await tx
          .insert(membershipPlans)
          .values({ gymId: t.gymId, name: input.name, durationValue: input.durationValue, durationUnit: input.durationUnit, feeAmount: input.fee, description: input.description ?? null })
          .returning();
        await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'plan.created', entityType: 'plan', entityId: p.id, after: view(p) }, tx as unknown as Db);
        return view(p);
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A plan with this name already exists');
      throw e;
    }
  }

  /** Editing a plan never touches existing memberships — they keep their snapshot terms. */
  async update(t: Tenant, id: string, input: z.infer<typeof planSchema>) {
    try {
      return await this.db.transaction(async (tx) => {
        const before = await this.get(t, id, tx as unknown as Db);
        const [p] = await tx
          .update(membershipPlans)
          .set({ name: input.name, durationValue: input.durationValue, durationUnit: input.durationUnit, feeAmount: input.fee, description: input.description ?? null, updatedAt: new Date() })
          .where(and(eq(membershipPlans.gymId, t.gymId), eq(membershipPlans.id, id)))
          .returning();
        await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'plan.updated', entityType: 'plan', entityId: id, before: view(before), after: view(p) }, tx as unknown as Db);
        return view(p);
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException('A plan with this name already exists');
      throw e;
    }
  }

  async setStatus(t: Tenant, id: string, active: boolean) {
    return this.db.transaction(async (tx) => {
      await this.get(t, id, tx as unknown as Db);
      const [p] = await tx.update(membershipPlans).set({ active, updatedAt: new Date() }).where(and(eq(membershipPlans.gymId, t.gymId), eq(membershipPlans.id, id))).returning();
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: active ? 'plan.activated' : 'plan.deactivated', entityType: 'plan', entityId: id }, tx as unknown as Db);
      return view(p);
    });
  }
}

@ApiTags('plans')
@ApiBearerAuth()
@Controller('plans')
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  /** Owners see all plans with live counts; members see active plans only. */
  @Get()
  @Roles('owner', 'member')
  list(@CurrentTenant() t: Tenant) {
    return this.plans.list(t);
  }

  @Post()
  @Roles('owner')
  create(@CurrentTenant() t: Tenant, @Body({ schema: planSchema }) body: z.infer<typeof planSchema>) {
    return this.plans.create(t, body);
  }

  @Patch(':id')
  @Roles('owner')
  update(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: planSchema }) body: z.infer<typeof planSchema>) {
    return this.plans.update(t, id, body);
  }

  @Patch(':id/status')
  @Roles('owner')
  setStatus(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: statusSchema }) body: z.infer<typeof statusSchema>) {
    return this.plans.setStatus(t, id, body.active);
  }
}
