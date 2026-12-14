import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AllowUnregistered, CurrentUser, Identity, type VerifiedIdentity } from '../common/auth-context.js';
import type { User } from '../db/schema.js';
import { InvitesService } from './invites.service.js';
import { AuthService } from './auth.service.js';

const completeSchema = z.object({ name: z.string().trim().min(2).max(80).optional() });
const claimSchema = z.object({ code: z.string().trim().min(4).max(20) });

@ApiTags('auth')
@ApiBearerAuth()
@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly invites: InvitesService) {}

  /** Exchange a fresh Firebase ID token for an app account; links invited member records by verified phone. */
  @Post('auth/complete')
  @HttpCode(200)
  @AllowUnregistered()
  @Throttle({ default: { limit: 30, ttl: 60_000 } }) // per IP — gym Wi-Fi means many members can share one address
  complete(@Identity() identity: VerifiedIdentity, @Body({ schema: completeSchema }) body: z.infer<typeof completeSchema>) {
    return this.auth.complete(identity, body.name);
  }

  /** Links the signed-in (Google) account to a member record using the invite code the gym shared. */
  @Post('auth/claim-invite')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } }) // slows down code guessing
  async claimInvite(@CurrentUser() user: User, @Identity() identity: VerifiedIdentity, @Body({ schema: claimSchema }) body: z.infer<typeof claimSchema>) {
    const linked = await this.invites.claim(user, body.code);
    return { ...linked, me: await this.auth.me(identity.uid) };
  }

  @Get('me')
  @AllowUnregistered()
  me(@Identity() identity: VerifiedIdentity) {
    return this.auth.me(identity.uid);
  }
}
