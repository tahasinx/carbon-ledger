import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { certificates, company, entries, factors, getDb, meters, output, products, readings, sites, weather, type Kind } from "@/db";
import { perUnit, validOn, type Edition } from "@/lib/carbon";
import { byMonth, covered } from "@/lib/consume";
import { daysBetween, firstOf, lengthOf, monthsOf, nextMonth, plus } from "@/lib/dates";
import { isoDate } from "@/lib/format";
import { stretchesOf } from "./meters";

export type Factor = typeof factors.$inferSelect;
/** One source at one site in one month. `guessed` is the part of the amount that nobody measured. */
export type Line = { siteId: number; site: string; key: string; name: string; kind: Kind; scope: 1 | 2 | 3; unit: string; month: string; amount: number; guessed: number; kg: number; kwh: number; renewable: boolean; factorId: number };
export type Gap = { meterId: number; meter: string; month: string; days: number };
export type Inventory = { year: number; until: string; warming: Edition; lines: Line[]; gaps: Gap[]; certificates: number; scope: { 1: number; 2: number; 3: number }; market: number; total: number };

export const theCompany = async () => (await getDb().select().from(company))[0]!;
export const allFactors = () => getDb().select().from(factors).orderBy(asc(factors.scope), asc(factors.name), asc(factors.validFrom));

/** Everything a year adds up to, from the first readings and papers each time. Nothing is stored in between. */
export async function inventory(year: number, now = new Date(), siteId?: number): Promise<Inventory> {
  const db = getDb(), from = `${year}-01-01`, end = `${year + 1}-01-01`, tomorrow = plus(isoDate(now), 1), until = tomorrow < end ? (tomorrow > from ? tomorrow : from) : end;
  const [house, all, places, mains, papers, green] = await Promise.all([
    theCompany(), allFactors(), db.select().from(sites),
    db.select().from(meters).orderBy(asc(meters.id)),
    db.select().from(entries).where(and(gte(entries.day, from), lt(entries.day, end))),
    db.select().from(certificates).where(eq(certificates.year, year)),
  ]);
  const site = new Map(places.map((s) => [s.id, s.name])), lines: Line[] = [], gaps: Gap[] = [];
  const add = (where: number, key: string, month: string, day: string, amount: number, guessed: number) => {
    const f = validOn(all, key, day)!;
    lines.push({ siteId: where, site: site.get(where)!, key, name: f.name, kind: f.kind, scope: f.scope as 1 | 2 | 3, unit: f.unit, month, amount, guessed, kg: amount * perUnit(f, house.warming), kwh: amount * f.kwh, renewable: f.renewable, factorId: f.id });
  };
  // What a submeter measures has already gone through its main meter.
  const count = mains.filter((x) => x.parentId === null && (siteId === undefined || x.siteId === siteId));
  const dials = count.length ? await db.select().from(readings).where(inArray(readings.meterId, count.map((x) => x.id))).orderBy(asc(readings.day), asc(readings.swap)) : [];
  for (const meter of count) {
    const mine = dials.filter((r) => r.meterId === meter.id);
    if (!mine.length) continue;
    const parts = stretchesOf(meter, mine), first = mine[0]!.day, last = meter.active ? until : mine.at(-1)!.day;
    // Days without a reading get what this meter used on an average day of the last twelve months it was read.
    const known = parts.slice(-13), length = known.reduce((s, p) => s + daysBetween(p.from, p.to), 0), daily = length ? known.reduce((s, p) => s + p.amount, 0) / length : 0;
    for (const u of byMonth(parts, monthsOf(year)[0]!, monthsOf(year)[11]!)) {
      const start = firstOf(u.month) > first ? firstOf(u.month) : first, stop = [firstOf(nextMonth(u.month)), last, until].sort()[0]!;
      const should = Math.max(0, daysBetween(start, stop)), missing = Math.max(0, should - covered(parts, start, stop)), guessed = missing * daily;
      if (missing >= 1) gaps.push({ meterId: meter.id, meter: meter.name, month: u.month, days: Math.round(missing) });
      if (u.amount + guessed > 0) add(meter.siteId, meter.factorKey, u.month, firstOf(u.month), u.amount + guessed, guessed);
    }
  }
  for (const e of papers) if (siteId === undefined || e.siteId === siteId) add(e.siteId, e.factorKey, e.day.slice(0, 7), e.day, e.amount, e.estimated ? e.amount : 0);
  const sum = (s: number) => lines.filter((l) => l.scope === s).reduce((t, l) => t + l.kg, 0);
  const scope = { 1: sum(1), 2: sum(2), 3: sum(3) }, grid = lines.filter((l) => l.kind === "grid"), bought = grid.reduce((t, l) => t + l.amount, 0);
  const paid = siteId === undefined ? Math.min(bought, green.reduce((t, c) => t + c.kwh, 0)) : 0;
  const market = scope[2] - (bought ? (grid.reduce((t, l) => t + l.kg, 0) * paid) / bought : 0);
  return { year, until, warming: house.warming, lines, gaps, certificates: paid, scope, market, total: scope[1] + scope[2] + scope[3] };
}

/** The lines of a year as one row for each source, largest first. */
export function bySource(inv: Inventory) {
  const map = new Map<string, Omit<Line, "month"> & { factorIds: Set<number> }>();
  for (const l of inv.lines) {
    const k = `${l.siteId}|${l.key}`, row = map.get(k);
    if (row) { row.amount += l.amount; row.guessed += l.guessed; row.kg += l.kg; row.kwh += l.kwh; row.factorIds.add(l.factorId); } else { const { month: _, ...rest } = l; map.set(k, { ...rest, factorIds: new Set([l.factorId]) }); }
  }
  return [...map.values()].sort((a, b) => b.kg - a.kg);
}
/** Megawatt hours as the European standard asks for them: electricity and fuel, renewable or not. */
export function energy(inv: Inventory) {
  const mwh = (f: (l: Line) => boolean) => inv.lines.filter(f).reduce((s, l) => s + l.kwh, 0) / 1000;
  const electricity = (l: Line) => l.kind === "grid" || l.kind === "solar" || l.kind === "heat", fuel = (l: Line) => l.kind === "fuel" && l.scope === 1;
  const paid = inv.certificates / 1000;
  return { electricity: { green: mwh((l) => electricity(l) && l.renewable) + paid, other: mwh((l) => electricity(l) && !l.renewable) - paid }, fuel: { green: mwh((l) => fuel(l) && l.renewable), other: mwh((l) => fuel(l) && !l.renewable) } };
}

/** Shares the direct and electric emissions of each site among what it made, by the effort each piece takes. */
export async function footprints(year: number, inv: Inventory) {
  const db = getDb(), months = monthsOf(year);
  const rows = await db.select({ p: products, month: output.month, amount: output.amount }).from(products).innerJoin(output, eq(output.productId, products.id)).where(and(gte(output.month, months[0]!), lt(output.month, `${year + 1}`)));
  const made = new Map<number, { product: typeof products.$inferSelect; amount: number }>();
  for (const r of rows) made.set(r.p.id, { product: r.p, amount: (made.get(r.p.id)?.amount ?? 0) + r.amount });
  return [...made.values()].map(({ product, amount }) => {
    const site = [...made.values()].filter((x) => x.product.siteId === product.siteId), effort = site.reduce((s, x) => s + x.amount * x.product.share, 0);
    const kg = inv.lines.filter((l) => l.siteId === product.siteId && l.scope < 3).reduce((s, l) => s + l.kg, 0), kwh = inv.lines.filter((l) => l.siteId === product.siteId && l.scope < 3).reduce((s, l) => s + l.kwh, 0);
    const part = effort ? (amount * product.share) / effort : 0;
    return { ...product, amount, kg: kg * part, each: amount ? (kg * part) / amount : 0, eachKwh: amount ? (kwh * part) / amount : 0 };
  }).sort((a, b) => b.kg - a.kg);
}
/** Heat of each month at a site, in degree days above the point where cooling begins. */
export async function heat(siteId: number, base: number) {
  const rows = await getDb().select().from(weather).where(eq(weather.siteId, siteId)), map = new Map<string, { sum: number; days: number }>();
  for (const r of rows) { const m = r.day.slice(0, 7), x = map.get(m) ?? map.set(m, { sum: 0, days: 0 }).get(m)!; x.sum += Math.max(0, r.mean - base); x.days++; }
  return new Map([...map].filter(([m, x]) => x.days >= lengthOf(m) - 2).map(([m, x]) => [m, (x.sum * lengthOf(m)) / x.days]));
}
