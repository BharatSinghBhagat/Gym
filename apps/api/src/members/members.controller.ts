import { Body, Controller, Get, HttpCode, Injectable, Param, Patch, Post, Query } from '@nestjs/common';
import { InvitesService } from '../auth/invites.service.js';
import { InjectDrizzle } from '@nestjs/drizzle';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { CurrentTenant, Roles, type Tenant } from '../common/auth-context.js';
import { addDays, todayIn } from '../common/dates.js';
import { rows, type Db } from '../db/db.js';
import { gyms, members, memberships } from '../db/schema.js';
import { PaymentsService } from '../payments/payments.service.js';
import {
  createMemberSchema,
  listQuerySchema,
  memberStatusSchema,
  membershipView,
  MembersService,
  renewSchema,
  updateMemberSchema,
  type ListQuery,
} from './members.service.js';

const uuidParam = z.uuid();

@ApiTags('members')
@ApiBearerAuth()
@Controller('members')
@Roles('owner')
export class MembersController {
  constructor(private readonly members: MembersService, private readonly invites: InvitesService) {}

  @Get()
  list(@CurrentTenant() t: Tenant, @Query({ schema: listQuerySchema }) q: ListQuery) {
    return this.members.list(t, q);
  }

  @Post()
  create(@CurrentTenant() t: Tenant, @Body({ schema: createMemberSchema }) body: z.infer<typeof createMemberSchema>) {
    return this.members.create(t, body);
  }

  @Get(':id')
  detail(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string) {
    return this.members.detail(t, id);
  }

  @Patch(':id')
  update(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: updateMemberSchema }) body: z.infer<typeof updateMemberSchema>) {
    return this.members.update(t, id, body);
  }

  @Patch(':id/status')
  setStatus(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: memberStatusSchema }) body: z.infer<typeof memberStatusSchema>) {
    return this.members.setStatus(t, id, body.status);
  }

  /** New one-time invite code (replaces any earlier one). The plain code is returned only here. */
  @Post(':id/invite')
  @HttpCode(200)
  invite(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string) {
    return this.invites.issue(t, id);
  }

  /** Disconnect the member's current Google login and issue a new invite (plain code returned once). */
  @Post(':id/reset-login')
  @HttpCode(200)
  resetLogin(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string) {
    return this.invites.resetLogin(t, id);
  }

  @Get(':id/memberships')
  memberships(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string) {
    return this.members.listMemberships(t, id);
  }

  /** Assign / renew. Requires `confirmed: true` — the owner has seen the computed dates. */
  @Post(':id/memberships')
  renew(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: renewSchema }) body: z.infer<typeof renewSchema>) {
    const { confirmed: _confirmed, ...input } = body;
    return this.members.addMembership(t, id, input);
  }
}

/* ───────── Member self-service ───────── */

const profileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.email().nullish(),
  whatsappOptIn: z.boolean().optional(),
});

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
@Roles('member')
export class MeController {
  constructor(private readonly members: MembersService, @InjectDrizzle() private readonly db: Db) {}

  /** The signed-in member's own record only — memberId comes from the server-side tenant context. */
  @Get('membership')
  async membership(@CurrentTenant() t: Tenant) {
    const detail = await this.members.detail(t, t.memberId!);
    const [gym] = await this.db.select({ name: gyms.name, contactPhone: gyms.contactPhone }).from(gyms).where(eq(gyms.id, t.gymId));
    const current =
      detail.memberships.find((m) => m.status === 'Active') ??
      [...detail.memberships].reverse().find((m) => m.status === 'Upcoming') ??
      detail.memberships[0] ??
      null;
    const next = current?.status === 'Active' ? ([...detail.memberships].reverse().find((m) => m.status === 'Upcoming') ?? null) : null;
    return { gym, member: { ...detail, memberships: undefined }, current, next, memberships: detail.memberships };
  }

  @Patch('profile')
  profile(@CurrentTenant() t: Tenant, @Body({ schema: profileSchema }) body: z.infer<typeof profileSchema>) {
    return this.members.update(t, t.memberId!, body, 'member_self');
  }
}

/* ───────── Dashboard ───────── */

@Injectable()
export class DashboardService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  async summary(t: Tenant, window = 7) {
    const today = todayIn(t.timezone);
    const soon = addDays(today, window);
    const [counts] = rows<Record<string, number>>(
      await this.db.execute(sql`
        with cur as (
          select distinct on (ms.member_id) ms.* from memberships ms where ms.gym_id = ${t.gymId}
          order by ms.member_id,
            (case when ms.start_date <= ${today} and ms.end_date >= ${today} then 0 when ms.start_date > ${today} then 1 else 2 end),
            (case when ms.start_date > ${today} then ms.start_date end) asc nulls last, ms.end_date desc)
        select
          (select count(*)::int from members where gym_id = ${t.gymId}) as "totalMembers",
          (select count(*)::int from members where gym_id = ${t.gymId} and status = 'Deactivated') as "deactivated",
          (select count(*)::int from members where gym_id = ${t.gymId} and status = 'Invited') as "invited",
          (select count(*)::int from memberships where gym_id = ${t.gymId} and start_date <= ${today} and end_date >= ${today}) as "activeMemberships",
          (select count(*)::int from memberships where gym_id = ${t.gymId} and start_date <= ${today} and end_date between ${today} and ${soon}) as "expiringSoon",
          (select count(*)::int from members m join cur c on c.member_id = m.id where m.gym_id = ${t.gymId} and m.status <> 'Deactivated' and c.end_date < ${today}) as "expired",
          (select count(*)::int from members m join cur c on c.member_id = m.id where m.gym_id = ${t.gymId} and c.start_date > ${today}) as "upcoming"
      `),
    );
    const planMix = rows<{ name: string; count: number }>(
      await this.db.execute(sql`
        select plan_name_snapshot as name, count(*)::int as count from memberships
        where gym_id = ${t.gymId} and start_date <= ${today} and end_date >= ${today}
        group by plan_name_snapshot order by count desc`),
    );
    const expiring = await this.db
      .select({ m: memberships, name: members.name })
      .from(memberships)
      .innerJoin(members, eq(members.id, memberships.memberId))
      .where(and(eq(memberships.gymId, t.gymId), sql`${memberships.startDate} <= ${today} and ${memberships.endDate} between ${today} and ${soon}`))
      .orderBy(memberships.endDate)
      .limit(10);
    return { today, window, ...counts, planMix, expiringList: expiring.map((r) => ({ memberId: r.m.memberId, memberName: r.name, ...membershipView(r.m, today) })) };
  }
}

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
@Roles('owner')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService, private readonly payments: PaymentsService) {}

  @Get('summary')
  async summary(@CurrentTenant() t: Tenant, @Query({ schema: z.object({ window: z.coerce.number().int().min(1).max(60).default(7) }) }) q: { window: number }) {
    const [members, revenue] = await Promise.all([this.dashboard.summary(t, q.window), this.payments.revenue(t)]);
    return { ...members, revenue };
  }
}

