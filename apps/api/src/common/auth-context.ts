import { createParamDecorator, SetMetadata, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { User } from '../db/schema.js';

/** Claims taken from a verified Firebase ID token. */
export interface VerifiedIdentity {
  uid: string;
  phone: string | null; // Firebase only issues phone_number after OTP verification
  email: string | null;
  emailVerified: boolean;
  name: string | null;
  signInProvider: string | null;
}

export type Role = 'owner' | 'member';

/** Resolved server-side from gym_users — never from client input. */
export interface Tenant {
  gymId: string;
  gymName: string;
  timezone: string;
  role: Role;
  userId: string;
  memberId: string | null;
}

export interface AppRequest extends Request {
  identity?: VerifiedIdentity;
  appUser?: User | null;
  tenant?: Tenant;
}

export const IS_PUBLIC = 'auth:public';
export const ALLOW_UNREGISTERED = 'auth:allowUnregistered';
export const ROLES = 'auth:roles';

/** No token required. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Valid Firebase token required, but the user row may not exist yet (sign-up completion). */
export const AllowUnregistered = () => SetMetadata(ALLOW_UNREGISTERED, true);
/** Requires an active role in the caller's current gym. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

export const Identity = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().identity!);
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().appUser!);
export const CurrentTenant = createParamDecorator((_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AppRequest>().tenant!);
