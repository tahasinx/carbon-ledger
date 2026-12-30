import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { bills, getDb, hours, measures, meters, output, products, readings } from "@/db";
import { byMonth, share } from "@/lib/consume";
import { DAY, daysBetween, lengthOf, monthOf, nextMonth, plus, toMs } from "@/lib/dates";
import { isoDate } from "@/lib/format";
import { expected, fit, running, trusted, type Fit } from "@/lib/normal";
import { heat, theCompany } from "./inventory";
import { readingsOf, stretchesOf } from "./meters";

/** Full months of a meter, next to what was made and how hot it was. */
export async function monthsFor(meter: typeof meters.$inferSelect) {
  const list = await readingsOf(meter.id);
  if (list.length < 2) return [];
  const parts = stretchesOf(meter, list), { coolingBase } = await theCompany(), db = getDb();
  const made = await db.select({ month: output.month, amount: sql<number>`sum(${output.amount} * ${products.share})::float` }).from(output).innerJoin(products, eq(products.id, output.productId)).where(eq(products.siteId, meter.siteId)).groupBy(output.month);
  const work = new Map(made.map((x) => [x.month, x.amount])), hot = await heat(meter.siteId, coolingBase);
  return byMonth(parts, monthOf(list[0]!.day), monthOf(list.at(-1)!.day)).filter((u) => u.days >= u.of - 1).map((u) => ({ month: u.month, used: (u.amount * u.of) / u.days, made: work.get(u.month) ?? null, heat: hot.get(u.month) ?? null }));
}
export type Normal = { fit: Fit; trusted: boolean; drivers: ("made" | "heat")[]; learned: [string, string]; months: { month: string; used: number; expected: number; gap: number; sum: number; learned: boolean; odd: boolean }[] };
/**
 * Learns from the first twelve full months, or from those before `until`, what this meter normally uses. Tries output,
 * heat, and both, and keeps the simplest that explains nearly as much as the best.
 */
export async function normal(meter: typeof meters.$inferSelect, until?: string): Promise<Normal | null> {
  if (meter.factorKey === "solar") return null; // the sun does not follow the orders
  const all = (await monthsFor(meter)).filter((x) => x.made !== null || x.heat !== null);
  const base = until ? all.filter((x) => x.month < monthOf(until)).slice(-24) : all.slice(0, 12);
  if (base.length < 9) return null;
  const tries = ([["made"], ["heat"], ["made", "heat"]] as ("made" | "heat")[][]).flatMap((drivers) => {
    const usable = base.filter((b) => drivers.every((d) => b[d] !== null)), f = usable.length >= 9 ? fit(usable.map((b) => drivers.map((d) => b[d]!)), usable.map((b) => b.used)) : null;
    return f && f.coefficients.slice(1).every((c) => c > 0) ? [{ drivers, f, usable }] : [];
  });
  const best = tries.sort((a, b) => a.f.sigma - b.f.sigma)[0];
  if (!best) return null;
  const pick = tries.filter((t) => t.f.sigma <= best.f.sigma * 1.08).sort((a, b) => a.drivers.length - b.drivers.length || a.f.sigma - b.f.sigma)[0]!;
  const shown = all.filter((x) => pick.drivers.every((d) => x[d] !== null)).map((x) => { const e = expected(pick.f, pick.drivers.map((d) => x[d]!)); return { month: x.month, used: x.used, expected: e, gap: x.used - e }; });
  const sums = running(shown.map((s) => s.gap));
  return { fit: pick.f, trusted: trusted(pick.f), drivers: pick.drivers, learned: [pick.usable[0]!.month, pick.usable.at(-1)!.month], months: shown.map((s, i) => ({ ...s, sum: sums[i]!, learned: pick.usable.some((u) => u.month === s.month), odd: Math.abs(s.gap) > 2 * pick.f.sigma })) };
}

/** What a measure has really saved: normal use learned before it, compared with every full month after it. */
export async function proof(row: typeof measures.$inferSelect, meter: typeof meters.$inferSelect) {
  if (row.status !== "done" || !row.since) return null;
  const model = await normal(meter, row.since), from = row.since.endsWith("-01") ? monthOf(row.since) : nextMonth(monthOf(row.since));
  if (!model) return null;
  const after = model.months.filter((x) => x.month >= from);
  if (!after.length) return null;
  const saved = -after.reduce((s, x) => s + x.gap, 0);
  // Random scatter shrinks with the root of the number of months. Two standard errors make about 95 in 100.
  return { months: after.length, saved, aYear: (saved * 12) / after.length, unsure: (2 * model.fit.sigma * Math.sqrt(after.length) * 12) / after.length, trusted: model.trusted };
}

export type Check = { bill: typeof bills.$inferSelect; metered: number | null; gap: number | null };
/** Holds each bill against the readings of the same days. */
export async function billChecks(meterIds: number[]): Promise<Check[]> {
  if (!meterIds.length) return [];
  const db = getDb(), list = await db.select().from(bills).where(inArray(bills.meterId, meterIds)).orderBy(sql`${bills.to} desc`), all = await db.select().from(meters).where(inArray(meters.id, meterIds)), dials = await db.select().from(readings).where(inArray(readings.meterId, meterIds)).orderBy(asc(readings.day), asc(readings.swap));
  return list.map((bill) => {
    const meter = all.find((x) => x.id === bill.meterId)!, parts = stretchesOf(meter, dials.filter((r) => r.meterId === meter.id)), days = parts.reduce((s, p) => s + Math.max(0, Math.min(toMs(p.to), toMs(bill.to)) - Math.max(toMs(p.from), toMs(bill.from))) / DAY, 0);
    if (days < daysBetween(bill.from, bill.to) - 0.5) return { bill, metered: null, gap: null };
    const metered = parts.reduce((s, p) => s + share(p, bill.from, bill.to), 0);
    return { bill, metered, gap: metered ? (bill.amount - metered) / metered : null };
  });
}
/** When energy is used: the average for each hour of each weekday over the last weeks, and what runs at night for nobody. */
export async function rhythm(meterId: number, weeks = 8) {
  const db = getDb(), [last] = await db.select({ day: sql<string | null>`max(${hours.day})` }).from(hours).where(eq(hours.meterId, meterId));
  if (!last?.day) return null;
  const rows = await db.select().from(hours).where(and(eq(hours.meterId, meterId), sql`${hours.day} > ${plus(last.day, -7 * weeks)}`));
  const cells = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ sum: 0, n: 0 })));
  for (const r of rows) { const c = cells[new Date(toMs(r.day)).getUTCDay()]![r.hour]!; c.sum += r.amount; c.n++; }
  const mean = cells.map((d) => d.map((c) => (c.n ? c.sum / c.n : 0))), sorted = rows.map((r) => r.amount).sort((a, b) => a - b);
  // The load that never goes away: what is exceeded in 95 of 100 hours.
  const base = sorted[Math.floor(sorted.length * 0.05)] ?? 0, total = sorted.reduce((s, v) => s + v, 0);
  return { cells: mean, base, share: total ? (base * rows.length) / total : 0, peak: sorted.at(-1) ?? 0, from: rows.reduce((a, r) => (r.day < a ? r.day : a), last.day), to: last.day };
}

export type Notice = { kind: "due" | "bill" | "split" | "odd"; meterId: number; meter: string; days?: number; share?: number; month?: string; no?: string };
/** What somebody should look at, found anew each time. */
export async function notices(now = new Date()): Promise<Notice[]> {
  const db = getDb(), all = await db.select().from(meters).where(eq(meters.active, true)).orderBy(asc(meters.id)), out: Notice[] = [], today = isoDate(now);
  const parts = new Map<number, ReturnType<typeof stretchesOf>>();
  for (const x of all) {
    const list = await readingsOf(x.id);
    parts.set(x.id, stretchesOf(x, list));
    const late = list.length ? daysBetween(list.at(-1)!.day, today) : null;
    if (late === null || late > x.everyDays + 5) out.push({ kind: "due", meterId: x.id, meter: x.name, days: late ?? undefined });
  }
  for (const c of await billChecks(all.map((x) => x.id))) if (c.gap !== null && Math.abs(c.gap) > 0.03 && daysBetween(c.bill.to, today) < 400) out.push({ kind: "bill", meterId: c.bill.meterId, meter: all.find((x) => x.id === c.bill.meterId)!.name, share: c.gap, no: c.bill.no });
  const last = monthOf(plus(`${monthOf(today)}-01`, -1));
  for (const main of all.filter((x) => all.some((y) => y.parentId === x.id))) {
    const of = (id: number) => { const [u] = byMonth(parts.get(id)!, last, last); return u && u.days >= lengthOf(last) - 1 ? u.amount : null; }, whole = of(main.id), inside = all.filter((y) => y.parentId === main.id).map((y) => of(y.id));
    if (whole && inside.every((v) => v !== null)) { const sum = inside.reduce((s, v) => s + v!, 0); if (sum > whole * 1.02) out.push({ kind: "split", meterId: main.id, meter: main.name, share: sum / whole - 1, month: last }); }
  }
  for (const x of all) { const n = await normal(x); const latest = n?.trusted ? n.months.at(-1) : undefined; if (latest?.odd && latest.gap > 0 && latest.month >= last) out.push({ kind: "odd", meterId: x.id, meter: x.name, share: latest.gap / latest.expected, month: latest.month }); }
  return out;
}
