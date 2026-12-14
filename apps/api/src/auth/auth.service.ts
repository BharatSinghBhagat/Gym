import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import type { VerifiedIdentity } from '../common/auth-context.js';
import type { Db } from '../db/db.js';
import { isListedOwner, ownerListActive } from '../common/owners.js';
import { gymUsers, gyms, members, users, type User } from '../db/schema.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class AuthService {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  /**
   * Called after every Firebase sign-in. Creates/updates the user row and links member
   * records ONLY through a Firebase-verified phone number (PRD §4.1): an email — even a
   * verified Google one — never links an account to a gym's member record.
   */
  async complete(identity: VerifiedIdentity, name?: string) {
    try {
      await this.db.transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({
            authProviderId: identity.uid,
            phone: identity.phone,
            email: identity.emailVerified ? identity.email : null,
            emailVerified: identity.emailVerified,
            name: name ?? identity.name,
            lastLoginAt: new Date(),
          })
          .onConflictDoUpdate({
            target: users.authProviderId,
            set: {
              // keep an existing verified phone/email if this sign-in method doesn't carry one
              phone: sql`coalesce(excluded.phone, ${users.phone})`,
              email: sql`coalesce(excluded.email, ${users.email})`,
              emailVerified: sql`${users.emailVerified} or excluded.email_verified`,
              name: sql`coalesce(${users.name}, excluded.name)`,
              lastLoginAt: new Date(),
              updatedAt: new Date(),
            },
          })
          .returning();

        if (user.phone) await this.linkMembersByPhone(tx as unknown as Db, user);
        if (ownerListActive() && isListedOwner(user)) await this.joinAsOwner(tx as unknown as Db, user);
      });
    } catch (e) {
      if (String((e as { code?: string; cause?: { code?: string } }).code ?? (e as { cause?: { code?: string } }).cause?.code) === '23505')
        throw new ConflictException('This phone number is already linked to a different login. Contact support.');
      throw e;
    }
    return this.me(identity.uid);
  }

  private async linkMembersByPhone(tx: Db, user: User) {
    const pending = await tx
      .select()
      .from(members)
      .where(and(eq(members.phone, user.phone!), isNull(members.userId), ne(members.status, 'Deactivated')));
    for (const m of pending) {
      await tx.update(members).set({ userId: user.id, status: 'Active', updatedAt: new Date() }).where(eq(members.id, m.id));
      await tx.insert(gymUsers).values({ gymId: m.gymId, userId: user.id, role: 'member' }).onConflictDoNothing();
      await this.audit.record({ gymId: m.gymId, actorUserId: user.id, action: 'member.account_linked', entityType: 'member', entityId: m.id, after: { via: 'verified_phone' } }, tx);
    }
  }

  /** A listed owner signs in: give them owner access to this server's gym (if it exists yet). */
  private async joinAsOwner(tx: Db, user: User) {
    const [gym] = await tx.select({ id: gyms.id }).from(gyms).orderBy(asc(gyms.createdAt)).limit(1);
    if (!gym) return; // first owner creates it via onboarding
    const [before] = await tx.select({ role: gymUsers.role, status: gymUsers.status }).from(gymUsers).where(and(eq(gymUsers.gymId, gym.id), eq(gymUsers.userId, user.id)));
    if (before?.role === 'owner' && before.status === 'Active') return;
    await tx.insert(gymUsers).values({ gymId: gym.id, userId: user.id, role: 'owner' })
      .onConflictDoUpdate({ target: [gymUsers.gymId, gymUsers.userId], set: { role: 'owner', status: 'Active', updatedAt: new Date() } });
    await this.audit.record({ gymId: gym.id, actorUserId: user.id, action: 'owner.joined', entityType: 'user', entityId: user.id, after: { via: 'OWNER_EMAILS', email: user.email } }, tx);
  }

  async me(uid: string) {
    const [user] = await this.db.select().from(users).where(eq(users.authProviderId, uid)).limit(1);
    const memberships = user
      ? await this.db
          .select({ id: gyms.id, name: gyms.name, role: gymUsers.role, status: gyms.status })
          .from(gymUsers)
          .innerJoin(gyms, eq(gyms.id, gymUsers.gymId))
          .where(and(eq(gymUsers.userId, user.id), eq(gymUsers.status, 'Active')))
      : [];
    const listed = !!user && isListedOwner(user);
    const visible = memberships.filter((g) => g.role !== 'owner' || !ownerListActive() || listed);
    const anyGym = ownerListActive() ? (await this.db.select({ id: gyms.id }).from(gyms).limit(1)).length > 0 : false;
    // May this account open the gym-setup screen? Listed owner and no gym yet (dev without a list: accounts with no gym at all).
    const canCreateGym = !!user && !visible.some((g) => g.role === 'owner') &&
      (ownerListActive() ? listed && !anyGym : process.env.NODE_ENV !== 'production' && visible.length === 0);
    return {
      user: user && { id: user.id, name: user.name, phone: user.phone, email: user.email, emailVerified: user.emailVerified },
      gyms: visible,
      canCreateGym,
    };
  }
}
