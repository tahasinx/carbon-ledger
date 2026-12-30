import { DAY, firstOf, lengthOf, monthsBetween, toMs } from "./dates";

/** One look at a dial. `swap` is the first value of a new device after the old one was read for the last time. */
export type Reading = { day: string; value: number; swap?: boolean };
export type Stretch = { from: string; to: string; amount: number };

/**
 * What went through a meter between two readings. A dial that went past its last nine begins again at zero.
 * Returns null when a value cannot be right: the dial would have to run backwards.
 */
export function used(before: Reading, after: Reading, digits: number, multiplier: number): number | null {
  if (after.swap) return null;
  const step = after.value - before.value;
  if (step >= 0) return step * multiplier;
  const turned = step + 10 ** digits;
  // Only believe in a full turn if the dial was near its end.
  return before.value > 0.9 * 10 ** digits && turned < 0.2 * 10 ** digits ? turned * multiplier : null;
}
/** Readings in order of time become stretches. Between the old and the new device nothing is counted. */
export function stretches(readings: Reading[], digits: number, multiplier: number): Stretch[] {
  const out: Stretch[] = [];
  for (let i = 1; i < readings.length; i++) {
    const amount = used(readings[i - 1]!, readings[i]!, digits, multiplier);
    if (amount !== null) out.push({ from: readings[i - 1]!.day, to: readings[i]!.day, amount });
  }
  return out;
}

export type MonthUse = { month: string; amount: number; days: number; of: number };
/** Spreads each stretch evenly over its days, and adds the days up to months. */
export function byMonth(list: Stretch[], from: string, to: string): MonthUse[] {
  const map = new Map(monthsBetween(from, to).map((m) => [m, { month: m, amount: 0, days: 0, of: lengthOf(m) }]));
  for (const s of list) {
    const length = (toMs(s.to) - toMs(s.from)) / DAY;
    if (length <= 0) continue;
    for (const m of map.values()) {
      const start = Math.max(toMs(s.from), toMs(firstOf(m.month))), end = Math.min(toMs(s.to), toMs(firstOf(m.month)) + m.of * DAY);
      if (end > start) { const days = (end - start) / DAY; m.days += days; m.amount += (s.amount * days) / length; }
    }
  }
  return [...map.values()];
}
/** The part of a bill that falls into other days than it was written for, by the same rule. */
export const share = (s: Stretch, from: string, to: string) => {
  const length = toMs(s.to) - toMs(s.from), over = Math.min(toMs(s.to), toMs(to)) - Math.max(toMs(s.from), toMs(from));
  return length > 0 && over > 0 ? (s.amount * over) / length : 0;
};
export const covered = (list: Stretch[], from: string, to: string) => list.reduce((sum, s) => sum + Math.max(0, Math.min(toMs(s.to), toMs(to)) - Math.max(toMs(s.from), toMs(from))) / DAY, 0);
