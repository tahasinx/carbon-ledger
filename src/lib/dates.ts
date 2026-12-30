/** Plain calendar days as "2026-03-31", free of time zones and clocks. */
export const DAY = 86_400_000;
export const toMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const plus = (day: string, n: number) => toDay(toMs(day) + n * DAY);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY);
export const monthOf = (day: string) => day.slice(0, 7);
export const monthsOf = (year: number) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}`);
export const firstOf = (month: string) => `${month}-01`;
export const nextMonth = (month: string) => { const [y, m] = month.split("-").map(Number) as [number, number]; return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`; };
export const lengthOf = (month: string) => daysBetween(firstOf(month), firstOf(nextMonth(month)));
export const monthsBetween = (from: string, to: string) => { const out: string[] = []; for (let m = from; m <= to; m = nextMonth(m)) out.push(m); return out; };
