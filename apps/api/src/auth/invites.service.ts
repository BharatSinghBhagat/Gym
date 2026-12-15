import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, gt, isNull, ne, sql } from 'drizzle-orm';
import { createHash, randomInt } from 'node:crypto';
import { AuditService } from '../audit/audit.service.js';
import type { Tenant } from '../common/auth-context.js';
import type { Db } from '../db/db.js';
import { gymUsers, gyms, members, users, type User } from '../db/schema.js';

/*
 * Google sign-in carries no phone number, so a member's login is linked to their gym record with a
 * one-time invite code the owner shares (usually on WhatsApp). 8 characters from a 32-letter alphabet
 * (no 0/O/1/I) ≈ 10^12 combinations; claims are rate-limited and codes expire, so guessing is impractical.
 * Only the SHA-256 hash is stored: a database leak doesn't reveal usable codes.
 */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const INVITE_TTL_DAYS = 14;

export const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const hashCode = (code: string) => createHash('sha256').update(normalizeCode(code)).digest('hex');
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const pretty = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

@Injectable()
export class InvitesService {
  constructor(@InjectDrizzle() private readonly db: Db, private readonly audit: AuditService) {}

  /** Issues (or replaces) a member's invite code. Returns the plain code once; it can't be read back later. */
  async issue(t: Tenant, memberId: string, tx: Db = this.db) {
    const [m] = await tx.select().from(members).where(and(eq(members.gymId, t.gymId), eq(members.id, memberId)));
    if (!m) throw new NotFoundException('Member not found');
    if (m.userId) throw new ConflictException('This member has already signed in — no invite needed');
    if (m.status === 'Deactivated') throw new BadRequestException('Reactivate this member before inviting them');
    const code = newCode();
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    await tx.update(members).set({ inviteCodeHash: hashCode(code), inviteExpiresAt: expiresAt, updatedAt: new Date() }).where(eq(members.id, m.id));
    await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'member.invite_issued', entityType: 'member', entityId: m.id, after: { expiresAt } }, tx);
    return { code: pretty(code), expiresAt: expiresAt.toISOString() };
  }

  /**
   * Owner disconnects a member's Google login (lost account, wrong person used the link…) and gets a
   * fresh invite in the same transaction. History and payments stay; the old login loses access at once.
   */
  async resetLogin(t: Tenant, memberId: string) {
    return this.db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;
      const [m] = await tx.select().from(members).where(and(eq(members.gymId, t.gymId), eq(members.id, memberId))).for('update');
      if (!m) throw new NotFoundException('Member not found');
      if (!m.userId) throw new BadRequestException("This member hasn't signed in yet — just send them an app invite");
      if (m.status === 'Deactivated') throw new BadRequestException('Reactivate this member first');
      const oldUserId = m.userId;
      await tx.update(members).set({ userId: null, status: 'Invited', updatedAt: new Date() }).where(eq(members.id, m.id));
      // Remove the old login's member access to this gym (never touches an owner row).
      await tx.delete(gymUsers).where(and(eq(gymUsers.gymId, t.gymId), eq(gymUsers.userId, oldUserId), eq(gymUsers.role, 'member')));
      await this.audit.record({ gymId: t.gymId, actorUserId: t.userId, action: 'member.login_reset', entityType: 'member', entityId: m.id, before: { userId: oldUserId } }, tx);
      return this.issue(t, m.id, tx);
    });
  }

  /** Links the signed-in user to the member record behind a valid code. */
  async claim(user: User, rawCode: string) {
    const code = normalizeCode(rawCode);
    const invalid = () => new BadRequestException("This invite code isn't valid or has expired. Ask the gym for a new one.");
    if (code.length !== 8) throw invalid();

    return this.db.transaction(async (txRaw) => {
      const tx = txRaw as unknown as Db;
      const [m] = await tx
        .select({ id: members.id, gymId: members.gymId, name: members.name })
        .from(members)
        .where(and(eq(members.inviteCodeHash, hashCode(code)), gt(members.inviteExpiresAt, new Date()), isNull(members.userId), ne(members.status, 'Deactivated')))
        .for('update');
      if (!m) throw invalid();

      const [existing] = await tx.select({ role: gymUsers.role }).from(gymUsers).where(and(eq(gymUsers.gymId, m.gymId), eq(gymUsers.userId, user.id)));
      if (existing?.role === 'owner') throw new ConflictException("You're the owner of this gym. The member should sign in with their own Google account.");
      const [already] = await tx.select({ id: members.id }).from(members).where(and(eq(members.gymId, m.gymId), eq(members.userId, user.id)));
      if (already) throw new ConflictException('This Google account is already linked to another member at this gym.');

      // Conditional update: if two people race with the same code, only one row update succeeds.
      const [linked] = await tx
        .update(members)
        .set({ userId: user.id, status: 'Active', inviteCodeHash: null, inviteExpiresAt: null, updatedAt: new Date() })
        .where(and(eq(members.id, m.id), isNull(members.userId)))
        .returning({ id: members.id });
      if (!linked) throw invalid();
      await tx
        .insert(gymUsers)
        .values({ gymId: m.gymId, userId: user.id, role: 'member' })
        .onConflictDoUpdate({ target: [gymUsers.gymId, gymUsers.userId], set: { status: 'Active', updatedAt: new Date() } });
      await this.audit.record({ gymId: m.gymId, actorUserId: user.id, action: 'member.account_linked', entityType: 'member', entityId: m.id, after: { via: 'invite_code' } }, tx);
      const [gym] = await tx.select({ id: gyms.id, name: gyms.name }).from(gyms).where(eq(gyms.id, m.gymId));
      // Fill in the member's name on the login if Google didn't give one.
      await tx.update(users).set({ name: sql`coalesce(${users.name}, ${m.name})` }).where(eq(users.id, user.id));
      return { gym, memberName: m.name };
    });
  }
}
