import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AllowUnregistered, Identity, type VerifiedIdentity } from '../common/auth-context.js';
import { AuthService } from './auth.service.js';

const completeSchema = z.object({ name: z.string().trim().min(2).max(80).optional() });

@ApiTags('auth')
@ApiBearerAuth()
@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Exchange a fresh Firebase ID token for an app account; links invited member records by verified phone. */
  @Post('auth/complete')
  @HttpCode(200)
  @AllowUnregistered()
  @Throttle({ default: { limit: 30, ttl: 60_000 } }) // per IP — gym Wi-Fi means many members can share one address
  complete(@Identity() identity: VerifiedIdentity, @Body({ schema: completeSchema }) body: z.infer<typeof completeSchema>) {
    return this.auth.complete(identity, body.name);
  }

  @Get('me')
  @AllowUnregistered()
  me(@Identity() identity: VerifiedIdentity) {
    return this.auth.me(identity.uid);
  }
}
