import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { CurrentTenant, Roles, type Tenant } from '../common/auth-context.js';
import {
  approveSchema,
  paymentListSchema,
  PaymentsService,
  recordPaymentSchema,
  rejectSchema,
  submitPaymentSchema,
  type PaymentListQuery,
} from './payments.service.js';

const uuidParam = z.uuid();
const file = (p: { data: Buffer; mimeType: string }) => new StreamableFile(p.data, { type: p.mimeType, length: p.data.length });

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
@Roles('owner')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list(@CurrentTenant() t: Tenant, @Query({ schema: paymentListSchema }) q: PaymentListQuery) {
    return this.payments.list(t, q);
  }

  /** Cash / UPI the owner received directly — saved as Approved, optionally renewing the membership. */
  @Post()
  record(@CurrentTenant() t: Tenant, @Body({ schema: recordPaymentSchema }) body: z.infer<typeof recordPaymentSchema>) {
    return this.payments.record(t, body);
  }

  @Get(':id')
  detail(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string) {
    return this.payments.detail(t, id);
  }

  @Get(':id/proof')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async proof(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string) {
    return file(await this.payments.proof(t, id));
  }

  @Post(':id/approve')
  @HttpCode(200)
  approve(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: approveSchema }) body: z.infer<typeof approveSchema>) {
    return this.payments.approve(t, id, body);
  }

  @Post(':id/reject')
  @HttpCode(200)
  reject(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string, @Body({ schema: rejectSchema }) body: z.infer<typeof rejectSchema>) {
    return this.payments.reject(t, id, body.reason);
  }
}

/* ───────── Member self-service ───────── */

@ApiTags('me')
@ApiBearerAuth()
@Controller('me/payments')
@Roles('member')
export class MyPaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  list(@CurrentTenant() t: Tenant) {
    return this.payments.listMine(t);
  }

  /** Upload a UPI screenshot. The member id comes from the server-side tenant, never the body. */
  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  submit(@CurrentTenant() t: Tenant, @Body({ schema: submitPaymentSchema }) body: z.infer<typeof submitPaymentSchema>) {
    return this.payments.submit(t, body);
  }

  @Get(':id/proof')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async proof(@CurrentTenant() t: Tenant, @Param('id', { schema: uuidParam }) id: string) {
    return file(await this.payments.proof(t, id, t.memberId!));
  }
}
