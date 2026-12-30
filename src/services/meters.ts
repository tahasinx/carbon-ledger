import { and, asc, eq, ne } from "drizzle-orm";
import { bills, entries, factors, files, getDb, hours, meters, output, products, readings, sites, weather } from "@/db";
import { stretches, used, type Reading } from "@/lib/consume";
import { daysBetween } from "@/lib/dates";
import { RuleError } from "@/lib/errors";
import { isoDate } from "@/lib/format";
import { m } from "@/lib/i18n/message";
import { must, need, note, type Ctx } from "./context";

export type MeterInput = { siteId: number; name: string; number: string; factorKey: string; parentId: number | null; digits: number; multiplier: number; everyDays: number; active: boolean };
export async function saveMeter(ctx: Ctx, input: MeterInput, id?: number) {
  need(ctx, "manage");
  const [same] = await ctx.tx.select().from(meters).where(and(eq(meters.number, input.number), id ? ne(meters.id, id) : undefined));
  if (same) throw new RuleError(m("{name} already has this number.", { name: same.name }));
  const [factor] = await ctx.tx.select().from(factors).where(eq(factors.key, input.factorKey)).limit(1);
  if (!factor || !["grid", "solar", "fuel", "heat"].includes(factor.kind)) throw new RuleError("A meter measures electricity, heat or fuel.");
  if (input.parentId) {
    const parent = must((await ctx.tx.select().from(meters).where(eq(meters.id, input.parentId)))[0]);
    if (parent.id === id || parent.parentId !== null) throw new RuleError("Choose a main meter, one that stands behind no other.");
    if (parent.siteId !== input.siteId || parent.factorKey !== input.factorKey) throw new RuleError("A submeter measures the same thing at the same site as its main meter.");
    const [child] = id ? await ctx.tx.select().from(meters).where(eq(meters.parentId, id)) : [];
    if (child) throw new RuleError("Other meters stand behind this one. It has to stay a main meter.");
  }
  if (id === undefined) { const [row] = await ctx.tx.insert(meters).values(input).returning(); await note(ctx, input.number, "Meter added"); return row!.id; }
  const old = must((await ctx.tx.select().from(meters).where(eq(meters.id, id)).for("update"))[0]);
  const [read] = await ctx.tx.select({ id: readings.id }).from(readings).where(eq(readings.meterId, id)).limit(1);
  if (read && (old.factorKey !== input.factorKey || old.multiplier !== input.multiplier || old.siteId !== input.siteId)) throw new RuleError("This meter has readings. Changing what it measures would rewrite the past. Add a new meter instead.");
  await ctx.tx.update(meters).set(input).where(eq(meters.id, id));
  await note(ctx, input.number, "Meter changed");
  return id;
}

/** Takes a reading only if the dial could have moved there. A new device is told in two steps: last value, then first. */
export async function addReading(ctx: Ctx, input: { meterId: number; day: string; value: number; swap: boolean; note: string }) {
  need(ctx, "record");
  const meter = must((await ctx.tx.select().from(meters).where(eq(meters.id, input.meterId)).for("update"))[0]);
  if (input.day > isoDate(ctx.at)) throw new RuleError("A reading cannot lie in the future.");
  if (input.value >= 10 ** meter.digits) throw new RuleError(m("This dial has {n} digits before the point.", { n: meter.digits }));
  const all = await ctx.tx.select().from(readings).where(eq(readings.meterId, meter.id)).orderBy(asc(readings.day), asc(readings.swap));
  if (all.some((r) => r.day === input.day && r.swap === input.swap)) throw new RuleError("There is already a reading for this day.");
  if (input.swap && !all.some((r) => r.day === input.day && !r.swap)) throw new RuleError("Enter the last value of the old device for this day first.");
  const next = [...all, { ...input, id: 0 }].sort((a, b) => a.day.localeCompare(b.day) || Number(a.swap) - Number(b.swap)), at = next.findIndex((r) => r.id === 0);
  for (const [a, b] of [[next[at - 1], next[at]], [next[at], next[at + 1]]] as const) if (a && b && !b.swap && used(a, b, meter.digits, 1) === null) throw new RuleError(m("The dial would run backwards: {a} on {from}, {b} on {to}.", { a: a.value, from: { date: a.day }, b: b.value, to: { date: b.day } }));
  await ctx.tx.insert(readings).values({ ...input, userId: ctx.user.id, createdAt: ctx.at });
  if (input.swap) await note(ctx, meter.number, m("New device from {day}", { day: { date: input.day } }));
}
export async function dropReading(ctx: Ctx, id: number) {
  need(ctx, "manage");
  const [r] = await ctx.tx.delete(readings).where(eq(readings.id, id)).returning();
  if (!r) return;
  const [meter] = await ctx.tx.select().from(meters).where(eq(meters.id, r.meterId));
  await note(ctx, meter!.number, m("Reading of {day} removed: {n}", { day: { date: r.day }, n: r.value }));
}
export async function readingsOf(meterId: number) { return getDb().select().from(readings).where(eq(readings.meterId, meterId)).orderBy(asc(readings.day), asc(readings.swap)); }
export const stretchesOf = (meter: { digits: number; multiplier: number }, list: Reading[]) => stretches(list, meter.digits, meter.multiplier);

/** Hourly values say when energy is used. The amount that is reported still comes from the dial. */
export async function addHours(ctx: Ctx, meterId: number, rows: { day: string; hour: number; amount: number }[]) {
  need(ctx, "record");
  must((await ctx.tx.select({ id: meters.id }).from(meters).where(eq(meters.id, meterId)))[0]);
  for (let i = 0; i < rows.length; i += 2000) await ctx.tx.insert(hours).values(rows.slice(i, i + 2000).map((r) => ({ meterId, ...r }))).onConflictDoNothing();
}

export type Upload = { name: string; data: string } | null;
const KINDS: [string, (b: Buffer) => boolean][] = [["application/pdf", (b) => b.subarray(0, 5).toString("latin1") === "%PDF-"], ["image/jpeg", (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff], ["image/png", (b) => b.subarray(1, 4).toString("latin1") === "PNG"], ["image/webp", (b) => b.subarray(8, 12).toString("latin1") === "WEBP"]];
/** Keeps the paper behind a number. The type is read from the content, not from the name. */
export async function keepFile(ctx: Ctx, file: Upload) {
  if (!file) return null;
  const content = Buffer.from(file.data, "base64"), kind = KINDS.find(([, is]) => is(content));
  if (!kind) throw new RuleError("Only PDF, JPEG, PNG and WebP files can be kept.");
  if (content.length > 8_000_000) throw new RuleError("A file can be at most 8 MB.");
  const { createHash } = await import("node:crypto");
  const [row] = await ctx.tx.insert(files).values({ name: file.name.replace(/[^\p{L}\p{N}. _()-]/gu, "_").slice(0, 120) || "file", type: kind[0], size: content.length, sha: createHash("sha256").update(content).digest("hex"), content }).returning({ id: files.id });
  return row!.id;
}
export async function addBill(ctx: Ctx, input: { meterId: number; no: string; from: string; to: string; amount: number; cost: number; file: Upload }) {
  need(ctx, "record");
  const meter = must((await ctx.tx.select().from(meters).where(eq(meters.id, input.meterId)))[0]);
  if (daysBetween(input.from, input.to) < 1) throw new RuleError("The bill has to end after it begins.");
  const all = await ctx.tx.select().from(bills).where(eq(bills.meterId, input.meterId));
  if (all.some((b) => b.no === input.no)) throw new RuleError(m("Bill {no} has already been entered.", { no: input.no }));
  const over = all.find((b) => b.from < input.to && input.from < b.to);
  if (over) throw new RuleError(m("Bill {no} already covers some of these days.", { no: over.no }));
  const { file, ...rest } = input;
  await ctx.tx.insert(bills).values({ ...rest, fileId: await keepFile(ctx, file), userId: ctx.user.id, createdAt: ctx.at });
  await note(ctx, meter.number, m("Bill {no} entered", { no: input.no }));
}
export async function dropBill(ctx: Ctx, id: number) {
  need(ctx, "manage");
  const [b] = await ctx.tx.delete(bills).where(eq(bills.id, id)).returning();
  if (b) { const [meter] = await ctx.tx.select().from(meters).where(eq(meters.id, b.meterId)); await note(ctx, meter!.number, m("Bill {no} removed", { no: b.no })); }
}

export async function addEntry(ctx: Ctx, input: { siteId: number; factorKey: string; day: string; amount: number; estimated: boolean; note: string; file: Upload }) {
  need(ctx, "record");
  const [factor] = await ctx.tx.select().from(factors).where(eq(factors.key, input.factorKey)).limit(1);
  if (!factor) throw new RuleError("Choose what it was.");
  if (factor.kind === "grid" || factor.kind === "solar") throw new RuleError("Electricity comes from a meter.");
  if (input.day > isoDate(ctx.at)) throw new RuleError("This day lies in the future.");
  // The same source from a meter and by hand would be counted twice.
  const [metered] = await ctx.tx.select().from(meters).where(and(eq(meters.siteId, input.siteId), eq(meters.factorKey, input.factorKey), eq(meters.active, true)));
  if (metered) throw new RuleError(m("{name} already measures this. It would be counted twice.", { name: metered.name }));
  const { file, ...rest } = input;
  await ctx.tx.insert(entries).values({ ...rest, fileId: await keepFile(ctx, file), userId: ctx.user.id, createdAt: ctx.at });
}
export async function dropEntry(ctx: Ctx, id: number) {
  need(ctx, "manage");
  const [e] = await ctx.tx.delete(entries).where(eq(entries.id, id)).returning();
  if (e) await note(ctx, "ENTRIES", m("Entry of {day} removed: {n}", { day: { date: e.day }, n: e.amount }));
}
export async function setOutput(ctx: Ctx, input: { productId: number; month: string; amount: number }) {
  need(ctx, "record");
  must((await ctx.tx.select().from(products).where(eq(products.id, input.productId)))[0]);
  await ctx.tx.insert(output).values(input).onConflictDoUpdate({ target: [output.productId, output.month], set: { amount: input.amount } });
}
export async function setWeather(ctx: Ctx, siteId: number, rows: { day: string; mean: number }[]) {
  need(ctx, "record");
  must((await ctx.tx.select().from(sites).where(eq(sites.id, siteId)))[0]);
  for (const r of rows) await ctx.tx.insert(weather).values({ siteId, ...r }).onConflictDoUpdate({ target: [weather.siteId, weather.day], set: { mean: r.mean } });
}
