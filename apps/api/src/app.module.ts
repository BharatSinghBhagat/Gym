import { Controller, Get, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { DrizzleModule } from '@nestjs/drizzle';
import { createObserveModule } from '@nestjs/observe';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { drizzle } from 'drizzle-orm/node-postgres';
import { z } from 'zod';
import { AuditService } from './audit/audit.service.js';
import { AuthController } from './auth/auth.controller.js';
import { AuthService } from './auth/auth.service.js';
import { InvitesService } from './auth/invites.service.js';
import { FirebaseAuthGuard, TenantGuard } from './auth/guards.js';
import { FirebaseTokenVerifier, TokenVerifier } from './auth/token-verifier.js';
import { Public } from './common/auth-context.js';
import { GymsController, GymsService } from './gyms/gyms.controller.js';
import { DashboardController, DashboardService, MeController, MembersController } from './members/members.controller.js';
import { MembersService } from './members/members.service.js';
import { MyPaymentsController, PaymentsController } from './payments/payments.controller.js';
import { PaymentsService, ProofPruneJob } from './payments/payments.service.js';
import { ScheduleModule } from '@nestjs/schedule';
import { PlansController, PlansService } from './plans/plans.controller.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required (Neon pooled connection string)'),
  FIREBASE_PROJECT_ID: z.string().min(1, 'FIREBASE_PROJECT_ID is required'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:4173'),
});

@Controller('health')
class HealthController {
  @Get()
  @Public()
  health() {
    return { ok: true, time: new Date().toISOString() };
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema: envSchema }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'api',
    }),
    DrizzleModule.forRootAsync({
      useFactory: () => ({
        drizzle,
        connection: { connectionString: process.env.DATABASE_URL, max: Number(process.env.DATABASE_POOL_MAX ?? 10) },
      }),
    }),
    // Global default; stricter limits on auth routes via @Throttle()
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    // Scheduled jobs (daily screenshot pruning). Off in tests so no timers run there.
    ...(process.env.NODE_ENV === 'test' ? [] : [ScheduleModule.forRoot()]),
  ],
  controllers: [HealthController, AuthController, GymsController, PlansController, MembersController, MeController, DashboardController, PaymentsController, MyPaymentsController],
  providers: [
    AuditService,
    AuthService,
    InvitesService,
    GymsService,
    PlansService,
    MembersService,
    DashboardService,
    PaymentsService,
    ProofPruneJob,
    { provide: TokenVerifier, useClass: FirebaseTokenVerifier },
    // Order matters: rate limit → authenticate → resolve tenant/role
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: FirebaseAuthGuard },
    { provide: APP_GUARD, useClass: TenantGuard },
  ],
})
export class AppModule {}
