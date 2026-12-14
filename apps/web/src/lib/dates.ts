import { addDays, addMonths, differenceInCalendarDays, format, parseISO } from "date-fns"
import type { DurationUnit, Membership, MembershipStatus } from "@/data/types"

export const ISO = "yyyy-MM-dd"
export const toISO = (d: Date) => format(d, ISO)
export const todayISO = () => toISO(new Date())
export const shiftDays = (iso: string, n: number) => toISO(addDays(parseISO(iso), n))
export const daysBetween = (fromIso: string, toIso: string) => differenceInCalendarDays(parseISO(toIso), parseISO(fromIso))

/** end_date is inclusive: a 1-month plan starting 1 Mar ends 31 Mar. */
export function computeEndDate(startIso: string, value: number, unit: DurationUnit) {
  const start = parseISO(startIso)
  const after = unit === "months" ? addMonths(start, value) : addDays(start, value)
  return toISO(addDays(after, -1))
}

/** Status is derived from dates in gym-local time — never stored blindly. */
export function membershipStatus(m: Pick<Membership, "startDate" | "endDate">, today = todayISO()): MembershipStatus {
  if (m.startDate > today) return "Upcoming"
  if (m.endDate < today) return "Expired"
  return "Active"
}

/**
 * PRD 8: early payment → renewal starts the day after current membership ends;
 * already-expired → starts today (owner may pick another date).
 */
export function suggestedRenewalStart(current: Membership | undefined, today = todayISO()) {
  if (current && current.endDate >= today) return shiftDays(current.endDate, 1)
  return today
}

export const fmtDate = (iso?: string) => (iso ? format(parseISO(iso), "d MMM yyyy") : "—")
export const fmtDateShort = (iso?: string) => (iso ? format(parseISO(iso), "d MMM") : "—")
export const fmtDateTime = (iso?: string) => (iso ? format(parseISO(iso), "d MMM yyyy, h:mm a") : "—")
