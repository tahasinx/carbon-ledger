import { createHash, randomBytes } from "node:crypto";
import { and, eq, ne } from "drizzle-orm";
import { apiKeys, certificates, company, factors, getDb, measures, meters, products, sites, targets, users, type Kind, type MeasureStatus } from "@/db";
import { checkPassword, hashPassword } from "@/lib/crypto";
import { RuleError } from "@/lib/errors";
import { m } from "@/lib/i18n/message";
import type { Edition } from "@/lib/carbon";
import type { Role } from "@/lib/permissions";
import { must, need, note, type Ctx } from "./context";

const digest = (key: string) => createHash("sha256").update(key).digest("hex");
/** The key itself is shown once. Only its fingerprint is kept. */
export async function createKey(ctx: Ctx, name: string) {
  need(ctx, "manage");
  const key = `cl_${randomBytes(24).toString("base64url")}`;
  await ctx.tx.insert(apiKeys).values({ name, hash: digest(key) });
  return key;
}
export async function removeKey(ctx: Ctx, id: number) { need(ctx, "manage"); await ctx.tx.delete(apiKeys).where(eq(apiKeys.id, id)); }
export async function keyOwner(key: string) {
  const [row] = await getDb().update(apiKeys).set({ usedAt: new Date() }).where(eq(apiKeys.hash, digest(key))).returning();
  return row ?? null;
}

const MIN = 10;
const long = (password: string) => { if (password.length < MIN) throw new RuleError(m("A password needs at least {n} characters.", { n: MIN })); return hashPassword(password); };
export async function saveUser(ctx: Ctx, input: { name: string; email: string; role: Role; active: boolean; password: string }, id?: number) {
  need(ctx, "manage");
  const email = input.email.trim().toLowerCase();
  const [same] = await ctx.tx.select().from(users).where(and(eq(users.email, email), id ? ne(users.id, id) : undefined));
  if (same) throw new RuleError("Somebody already uses this email.");
  if (id === undefined) { await ctx.tx.insert(users).values({ name: input.name, email, role: input.role, passwordHash: long(input.password) }); return; }
  if (id === ctx.user.id && (input.role !== "manager" || !input.active)) throw new RuleError("You cannot take your own access away.");
  await ctx.tx.update(users).set({ name: input.name, email, role: input.role, active: input.active, ...(input.password ? { passwordHash: long(input.password), passwordChangedAt: ctx.at, failedLogins: 0, lockedUntil: null } : {}) }).where(eq(users.id, id));
}
export async function changePassword(ctx: Ctx, old: string, next: string) {
  const me = must((await ctx.tx.select().from(users).where(eq(users.id, ctx.user.id)))[0]);
  if (!checkPassword(old, me.passwordHash)) throw new RuleError("The current password is wrong.");
  await ctx.tx.update(users).set({ passwordHash: long(next), passwordChangedAt: ctx.at }).where(eq(users.id, me.id));
}


export async function saveCompany(ctx: Ctx, input: { name: string; warming: Edition; currency: string; coolingBase: number }) {
  need(ctx, "manage");
  await ctx.tx.insert(company).values({ id: 1, ...input }).onConflictDoUpdate({ target: company.id, set: input });
  await note(ctx, "COMPANY", "Company changed");
}
export async function saveSite(ctx: Ctx, input: { name: string; place: string; active: boolean }, id?: number) {
  need(ctx, "manage");
  if (id === undefined) return (await ctx.tx.insert(sites).values(input).returning())[0]!.id;
  await ctx.tx.update(sites).set(input).where(eq(sites.id, id));
  return id;
}
export type FactorInput = { key: string; name: string; kind: Kind; scope: number; unit: string; validFrom: string; co2: number; ch4: number; n2o: number; other: number; kwh: number; renewable: boolean; source: string; link: string };
/** A factor is never overwritten: a new edition begins on its day, and the years before keep theirs. */
export async function addFactor(ctx: Ctx, input: FactorInput) {
  need(ctx, "manage");
  if (!/^[a-z0-9-]{2,40}$/.test(input.key)) throw new RuleError("Use small letters, digits and hyphens for the short name.");
  if (input.link && !/^https?:\/\//.test(input.link)) throw new RuleError("A link begins with https://");
  if ((input.kind === "grid" || input.kind === "solar") && (input.scope !== 2 || input.unit !== "kWh")) throw new RuleError("Electricity is counted in kWh and belongs to scope 2.");
  const all = await ctx.tx.select().from(factors).where(eq(factors.key, input.key));
  if (all.some((f) => f.validFrom === input.validFrom)) throw new RuleError("There is already an edition that begins on this day.");
  if (all[0] && (all[0].unit !== input.unit || all[0].scope !== input.scope || all[0].kind !== input.kind)) throw new RuleError(m("An edition of {key} has to keep its unit, kind and scope.", { key: input.key }));
  await ctx.tx.insert(factors).values(input);
  await note(ctx, "FACTORS", m("{name} from {day} added", { name: input.name, day: { date: input.validFrom } }));
}
export async function saveProduct(ctx: Ctx, input: { siteId: number; name: string; unit: string; share: number; active: boolean }, id?: number) {
  need(ctx, "manage");
  if (id === undefined) return (await ctx.tx.insert(products).values(input).returning())[0]!.id;
  await ctx.tx.update(products).set(input).where(eq(products.id, id));
  return id;
}
export async function saveTarget(ctx: Ctx, input: { name: string; baseYear: number; year: number; cut: number; scopes: "12" | "123" }, id?: number) {
  need(ctx, "manage");
  if (input.year <= input.baseYear) throw new RuleError("The target has to lie after the base year.");
  if (id === undefined) await ctx.tx.insert(targets).values(input); else await ctx.tx.update(targets).set(input).where(eq(targets.id, id));
  await note(ctx, "TARGETS", m("{name}: {cut} % less than {base} by {year}", { name: input.name, cut: Math.round(input.cut * 1000) / 10, base: String(input.baseYear), year: String(input.year) }));
}
export async function dropTarget(ctx: Ctx, id: number) { need(ctx, "manage"); const [t] = await ctx.tx.delete(targets).where(eq(targets.id, id)).returning(); if (t) await note(ctx, "TARGETS", m("{name} removed", { name: t.name })); }
export async function saveMeasure(ctx: Ctx, input: { meterId: number; name: string; promised: number; cost: number; status: MeasureStatus; since: string | null }, id?: number) {
  need(ctx, "manage");
  if (input.status === "done" && !input.since) throw new RuleError("Say since when it works.");
  must((await ctx.tx.select().from(meters).where(eq(meters.id, input.meterId)))[0]);
  if (id === undefined) await ctx.tx.insert(measures).values(input); else await ctx.tx.update(measures).set(input).where(eq(measures.id, id));
}
export async function addCertificate(ctx: Ctx, input: { ref: string; source: string; year: number; kwh: number }) {
  need(ctx, "manage");
  const [same] = await ctx.tx.select().from(certificates).where(eq(certificates.ref, input.ref));
  if (same) throw new RuleError(m("Certificate {ref} has already been used, for {year}.", { ref: input.ref, year: String(same.year) }));
  await ctx.tx.insert(certificates).values(input);
}
export async function dropCertificate(ctx: Ctx, id: number) { need(ctx, "manage"); const [c] = await ctx.tx.delete(certificates).where(eq(certificates.id, id)).returning(); if (c) await note(ctx, "CERTIFICATES", m("{name} removed", { name: c.ref })); }
