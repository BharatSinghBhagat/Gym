import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq } from 'drizzle-orm';
import { ALLOW_UNREGISTERED, IS_PUBLIC, ROLES, type AppRequest, type Role } from '../common/auth-context.js';
import type { Db } from '../db/db.js';
import { gymUsers, gyms, members, users } from '../db/schema.js';
import { isListedOwner, ownerListActive } from '../common/owners.js';
import { TokenVerifier } from './token-verifier.js';

/** 1) Every route needs a valid Firebase ID token unless marked @Public(). */
@Injectable()
export class FirebaseAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: TokenVerifier,
    @InjectDrizzle() private readonly db: Db,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new UnauthorizedException('Missing bearer token');

    try {
      req.identity = await this.verifier.verify(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    const [user] = await this.db.select().from(users).where(eq(users.authProviderId, req.identity.uid)).limit(1);
    req.appUser = user ?? null;

    if (!user && !this.reflector.getAllAndOverride<boolean>(ALLOW_UNREGISTERED, targets))
      throw new UnauthorizedException('Account setup incomplete — call POST /api/auth/complete first');
    if (user?.accountStatus === 'Disabled') throw new ForbiddenException('Account disabled');
    return true;
  }
}

/**
 * 2) For routes with @Roles(): resolve the caller's gym + role from gym_users (server-side).
 * A client may *choose* among its own gyms with the X-Gym-Id header, but that choice is
 * validated against gym_users — it can never grant access to a gym the user isn't part of.
 */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectDrizzle() private readonly db: Db,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (!roles?.length) return true;

    const req = ctx.switchToHttp().getRequest<AppRequest>();
    const user = req.appUser;
    if (!user) throw new UnauthorizedException();

    const links = await this.db
      .select({ gymId: gymUsers.gymId, role: gymUsers.role, gymName: gyms.name, timezone: gyms.timezone, gymStatus: gyms.status })
      .from(gymUsers)
      .innerJoin(gyms, eq(gyms.id, gymUsers.gymId))
      .where(and(eq(gymUsers.userId, user.id), eq(gymUsers.status, 'Active')));

    const wanted = req.header('x-gym-id');
    // When OWNER_EMAILS is set it is the source of truth: an owner removed from the list loses owner access at once.
    const ownerOk = !ownerListActive() || isListedOwner(user);
    const candidates = links.filter((l) => roles.includes(l.role) && (l.role !== 'owner' || ownerOk));
    const link = wanted ? candidates.find((l) => l.gymId === wanted) : (candidates.find((l) => l.role === 'owner') ?? candidates[0]);
    if (!link) throw new ForbiddenException(wanted ? 'You do not have access to this gym' : 'This action requires a gym role you do not have');
    if (link.gymStatus !== 'Active') throw new ForbiddenException('This gym workspace is suspended');

    let memberId: string | null = null;
    if (link.role === 'member') {
      const [m] = await this.db
        .select({ id: members.id, status: members.status })
        .from(members)
        .where(and(eq(members.gymId, link.gymId), eq(members.userId, user.id)))
        .limit(1);
      if (!m || m.status === 'Deactivated') throw new ForbiddenException('Your membership access is deactivated');
      memberId = m.id;
    }

    req.tenant = { gymId: link.gymId, gymName: link.gymName, timezone: link.timezone, role: link.role, userId: user.id, memberId };
    return true;
  }
}
