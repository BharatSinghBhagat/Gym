import { Injectable, Logger } from '@nestjs/common';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import type { VerifiedIdentity } from '../common/auth-context.js';

/** Abstract so tests can swap in a fake verifier without touching Firebase. */
export abstract class TokenVerifier {
  abstract verify(idToken: string): Promise<VerifiedIdentity>;
}

/**
 * Verifies Firebase ID tokens with firebase-admin. Only the project ID is needed —
 * signature keys are Google's public certs, so no service-account secret lives in this app.
 */
@Injectable()
export class FirebaseTokenVerifier extends TokenVerifier {
  private readonly logger = new Logger(FirebaseTokenVerifier.name);

  constructor() {
    super();
    const projectId = process.env.FIREBASE_PROJECT_ID;
    if (!projectId) this.logger.warn('FIREBASE_PROJECT_ID is not set — every authenticated request will be rejected.');
    if (!getApps().length) initializeApp({ projectId });
  }

  async verify(idToken: string): Promise<VerifiedIdentity> {
    // checkRevoked=false keeps this fast; revocation checks can be enabled for sensitive routes later.
    const t = await getAuth().verifyIdToken(idToken);
    return {
      uid: t.uid,
      phone: t.phone_number ?? null,
      email: t.email ?? null,
      emailVerified: t.email_verified === true,
      name: (t.name as string | undefined) ?? null,
      signInProvider: t.firebase?.sign_in_provider ?? null,
    };
  }
}
