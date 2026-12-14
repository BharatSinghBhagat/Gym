/** Date helpers on gym-local calendar dates ("yyyy-MM-dd"). No timezone drift: pure UTC arithmetic on dates. */

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(s: string): boolean {
  if (!ISO.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

const toDate = (s: string) => new Date(`${s}T00:00:00Z`);
const toIso = (d: Date) => d.toISOString().slice(0, 10);

export function addDays(iso: string, n: number): string {
  const d = toDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toIso(d);
}

/** Adds calendar months, clamping to the last day of the target month (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(iso: string, n: number): string {
  const d = toDate(iso);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return toIso(d);
}

/**
 * end_date is INCLUSIVE (PRD §8): a 1-month plan from 1 Mar ends 31 Mar;
 * a 30-day plan from 1 Mar ends 30 Mar.
 */
export function computeEndDate(start: string, value: number, unit: 'days' | 'months'): string {
  const after = unit === 'months' ? addMonths(start, value) : addDays(start, value);
  return addDays(after, -1);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000);
}

export type MembershipStatus = 'Upcoming' | 'Active' | 'Expired';

export function membershipStatus(m: { startDate: string; endDate: string }, today: string): MembershipStatus {
  if (m.startDate > today) return 'Upcoming';
  if (m.endDate < today) return 'Expired';
  return 'Active';
}

/** Today's calendar date in the gym's timezone (e.g. Asia/Kolkata). */
export function todayIn(timezone: string, now = new Date()): string {
  // en-CA formats as yyyy-MM-dd
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
