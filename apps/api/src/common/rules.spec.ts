import { addMonths, computeEndDate, daysBetween, isIsoDate, membershipStatus, todayIn } from './dates.js';
import { normalizeIndianMobile } from './phone.js';

describe('membership date rules (PRD §8: end_date inclusive)', () => {
  it.each([
    ['2026-03-01', 1, 'months', '2026-03-31'],
    ['2026-03-15', 1, 'months', '2026-04-14'],
    ['2026-01-01', 3, 'months', '2026-03-31'],
    ['2026-01-01', 12, 'months', '2026-12-31'],
    ['2026-03-01', 30, 'days', '2026-03-30'],
    ['2026-12-20', 15, 'days', '2027-01-03'],
    ['2028-02-01', 1, 'months', '2028-02-29'], // leap year
  ] as const)('%s + %i %s ends %s', (start, v, unit, end) => {
    expect(computeEndDate(start, v, unit)).toBe(end);
  });

  it('clamps month-end starts', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(computeEndDate('2026-01-31', 1, 'months')).toBe('2026-02-27');
  });

  it('derives status from dates with an inclusive end date', () => {
    const m = { startDate: '2026-03-01', endDate: '2026-03-31' };
    expect(membershipStatus(m, '2026-02-28')).toBe('Upcoming');
    expect(membershipStatus(m, '2026-03-01')).toBe('Active');
    expect(membershipStatus(m, '2026-03-31')).toBe('Active');
    expect(membershipStatus(m, '2026-04-01')).toBe('Expired');
  });

  it('computes "today" in the gym timezone, not UTC', () => {
    // 20:00 UTC on 31 Mar = 01:30 IST on 1 Apr
    const instant = new Date('2026-03-31T20:00:00Z');
    expect(todayIn('Asia/Kolkata', instant)).toBe('2026-04-01');
    expect(todayIn('UTC', instant)).toBe('2026-03-31');
  });

  it('validates ISO dates strictly', () => {
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
    expect(isIsoDate('20-1-2026')).toBe(false);
    expect(daysBetween('2026-03-01', '2026-03-31')).toBe(30);
  });
});

describe('Indian mobile normalisation', () => {
  it.each([
    ['9876543210', '+919876543210'],
    ['+91 98765 43210', '+919876543210'],
    ['09876543210', '+919876543210'],
    ['919876543210', '+919876543210'],
  ])('%s → %s', (input, out) => expect(normalizeIndianMobile(input)).toBe(out));

  it.each(['12345', '5876543210', '98765432101', 'abc'])('rejects %s', (input) => expect(normalizeIndianMobile(input)).toBeNull());
});
