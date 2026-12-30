import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { certificates, factors, getDb, statements, targets, users } from "@/db";
import { perUnit, type Edition } from "@/lib/carbon";
import { RuleError } from "@/lib/errors";
import { isoDate } from "@/lib/format";
import { m } from "@/lib/i18n/message";
import { plain, seal } from "@/lib/seal";
import { need, note, type Ctx } from "./context";
import { bySource, energy, footprints, inventory, theCompany } from "./inventory";

/** Rounded once, here, so that every reader and every later check sees the same figures. */
const round = (v: number, places = 3) => Math.round(v * 10 ** places) / 10 ** places;
export type Statement = {
  company: string; year: number; until: string; warming: Edition;
  tonnes: { scope1: number; scope2: number; scope2market: number; scope3: number; total: number };
  mwh: { electricity: { green: number; other: number }; fuel: { green: number; other: number } };
  sources: { site: string; name: string; scope: number; amount: number; unit: string; tonnes: number; guessed: number; factors: { each: number; from: string; source: string; link: string }[] }[];
  gaps: { meter: string; month: string; days: number }[]; certificates: { ref: string; source: string; kwh: number }[];
  products: { name: string; unit: string; amount: number; each: number }[];
  targets: { name: string; baseYear: number; base: number; year: number; cut: number; goal: number; scopes: string }[];
};
/** The figures a target speaks about: scopes 1 and 2 by location, or all three. */
export const inScope = (t: { scope1: number; scope2: number; scope3: number }, scopes: "12" | "123") => t.scope1 + t.scope2 + (scopes === "123" ? t.scope3 : 0);

export async function draft(year: number, now = new Date()): Promise<Statement> {
  const db = getDb(), [inv, house, aims, green] = [await inventory(year, now), await theCompany(), await db.select().from(targets).orderBy(asc(targets.year)), await db.select().from(certificates).where(eq(certificates.year, year)).orderBy(asc(certificates.id))];
  const rows = bySource(inv), known = rows.length ? await db.select().from(factors).where(inArray(factors.id, rows.flatMap((r) => [...r.factorIds]))) : [], e = energy(inv), made = await footprints(year, inv);
  const t = (kg: number) => round(kg / 1000);
  const goals: Statement["targets"] = [];
  for (const a of aims) { const b = await inventory(a.baseYear, now), base = t(inScope({ scope1: b.scope[1], scope2: b.scope[2], scope3: b.scope[3] }, a.scopes)); goals.push({ name: a.name, baseYear: a.baseYear, base, year: a.year, cut: a.cut, goal: round(base * (1 - a.cut)), scopes: a.scopes }); }
  return {
    company: house.name, year, until: inv.until, warming: inv.warming,
    tonnes: { scope1: t(inv.scope[1]), scope2: t(inv.scope[2]), scope2market: t(inv.market), scope3: t(inv.scope[3]), total: t(inv.total) },
    mwh: { electricity: { green: round(e.electricity.green), other: round(e.electricity.other) }, fuel: { green: round(e.fuel.green), other: round(e.fuel.other) } },
    sources: rows.map((r) => ({ site: r.site, name: r.name, scope: r.scope, amount: round(r.amount), unit: r.unit, tonnes: t(r.kg), guessed: r.amount ? round(r.guessed / r.amount, 4) : 0, factors: known.filter((f) => r.factorIds.has(f.id)).sort((a, b) => a.validFrom.localeCompare(b.validFrom)).map((f) => ({ each: round(perUnit(f, inv.warming), 6), from: f.validFrom, source: f.source, link: f.link })) })),
    gaps: inv.gaps.map(({ meter, month, days }) => ({ meter, month, days })), certificates: green.map(({ ref, source, kwh }) => ({ ref, source, kwh })),
    products: made.map((p) => ({ name: p.name, unit: p.unit, amount: p.amount, each: round(p.each, 4) })), targets: goals,
  };
}

export async function give(ctx: Ctx, year: number, reason: string) {
  need(ctx, "manage");
  if (isoDate(ctx.at) < `${year + 1}-01-01`) throw new RuleError(m("The year {year} is not over yet.", { year: String(year) }));
  const old = await ctx.tx.select().from(statements).orderBy(desc(statements.id)).limit(1).for("update"), [same] = await ctx.tx.select().from(statements).where(eq(statements.year, year)).orderBy(desc(statements.version)).limit(1);
  const content = await draft(year, ctx.at);
  if (!content.sources.length) throw new RuleError("There is nothing in this year yet.");
  if (same) {
    if (plain(same.content) === plain(content)) throw new RuleError("Nothing has changed since the last version.");
    if (reason.trim().length < 5) throw new RuleError("Say why the statement is given out again.");
  }
  const before = old[0]?.hash ?? null;
  const [row] = await ctx.tx.insert(statements).values({ year, version: (same?.version ?? 0) + 1, content, before, hash: seal(content, before), reason: same ? reason.trim() : "", userId: ctx.user.id, createdAt: ctx.at }).returning();
  await note(ctx, `STATEMENT ${year}`, m("Version {n} given out", { n: row!.version }));
  return row!;
}
/** Works the whole chain out again. A changed figure anywhere breaks its own seal and every later one. */
export async function verify() {
  const rows = await getDb().select().from(statements).orderBy(asc(statements.id));
  let before: string | null = null;
  return new Map(rows.map((r) => { const whole = r.before === before && seal(r.content, before) === r.hash; before = r.hash; return [r.id, whole]; }));
}
export const given = () => getDb().select({ s: statements, by: users.name }).from(statements).innerJoin(users, eq(users.id, statements.userId)).orderBy(desc(statements.year), desc(statements.version));
export async function statement(id: number) { const [row] = await getDb().select({ s: statements, by: users.name }).from(statements).innerJoin(users, eq(users.id, statements.userId)).where(eq(statements.id, id)); return row ?? null; }
export async function versionBefore(s: { year: number; version: number }) { const [row] = await getDb().select().from(statements).where(and(eq(statements.year, s.year), eq(statements.version, s.version - 1))); return row ?? null; }
