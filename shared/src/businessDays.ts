export const REFUND_DEADLINE_BUSINESS_DAYS = 3;

const DAY_MS = 86_400_000;
const COLOMBIA_UTC_OFFSET_MS = 5 * 3_600_000;

const FIXED_HOLIDAYS = [
  [1, 1],
  [5, 1],
  [7, 20],
  [8, 7],
  [12, 8],
  [12, 25],
] as const;

const MONDAY_HOLIDAYS = [
  [1, 6],
  [3, 19],
  [6, 29],
  [7, 9],
  [8, 15],
  [10, 12],
  [11, 1],
  [11, 11],
] as const;

const DAYS_FROM_EASTER = [-3, -2, 43, 64, 71] as const;

const toIsoDate = (time: number) => new Date(time).toISOString().slice(0, 10);

function easterSunday(year: number): number {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

function mondayFrom(time: number): number {
  return time + ((8 - new Date(time).getUTCDay()) % 7) * DAY_MS;
}

function colombianHolidays(year: number): string[] {
  const easter = easterSunday(year);
  return [
    ...FIXED_HOLIDAYS.map(([month, day]) => Date.UTC(year, month - 1, day)),
    ...MONDAY_HOLIDAYS.map(([month, day]) =>
      mondayFrom(Date.UTC(year, month - 1, day)),
    ),
    ...DAYS_FROM_EASTER.map((days) => easter + days * DAY_MS),
  ].map(toIsoDate);
}

export function isColombianHoliday(isoDate: string): boolean {
  return colombianHolidays(Number(isoDate.slice(0, 4))).includes(isoDate);
}

function isBusinessDay(time: number): boolean {
  const weekday = new Date(time).getUTCDay();
  return (
    weekday !== 0 && weekday !== 6 && !isColombianHoliday(toIsoDate(time))
  );
}

export function refundDueDate(openedAt: Date): string {
  let day = Date.parse(
    toIsoDate(openedAt.getTime() - COLOMBIA_UTC_OFFSET_MS),
  );
  let pending = REFUND_DEADLINE_BUSINESS_DAYS;
  while (pending > 0) {
    day += DAY_MS;
    if (isBusinessDay(day)) pending -= 1;
  }
  return toIsoDate(day);
}
