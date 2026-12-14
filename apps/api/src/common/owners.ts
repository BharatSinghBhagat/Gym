import type { User } from '../db/schema.js';

/*
 * OWNER_EMAILS = comma-separated Google emails that own this gym (this server runs one gym).
 * - Listed accounts get owner access automatically when they sign in; the first one creates the gym.
 * - Removing an email from the list removes that person's owner access on their next request.
 * - Production with an empty list: nobody can create a gym. Dev / tests with an empty list: no restriction.
 */
export const ownerEmails = () => (process.env.OWNER_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
export const ownerListActive = () => ownerEmails().length > 0;
export const isListedOwner = (u: Pick<User, 'email' | 'emailVerified'>) => !!u.email && u.emailVerified && ownerEmails().includes(u.email.toLowerCase());
