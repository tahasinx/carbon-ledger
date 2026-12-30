import { asc, eq, sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bills, factors, getDb, getPool, measures, meters, readings, statements } from "@/db";
import { seedBase, seedDemo, wipe } from "@/db/demo";
import type { User } from "@/lib/permissions";
import { billChecks, normal, notices, proof, rhythm } from "@/services/analysis";
import { transact } from "@/services/context";
import { takeTable } from "@/services/intake";
import { bySource, energy, footprints, inventory } from "@/services/inventory";
import * as book from "@/services/meters";
import * as people from "@/services/people";
import { draft, give, verify } from "@/services/report";

if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Tests erase data. Point DATABASE_URL at a database with 'test' in its name.");
const db = getDb(), NOW = new Date("2027-01-10T06:00:00Z");
let boss: User, clerk: User, auditor: User;
beforeAll(() => migrate(db, { migrationsFolder: "drizzle" }));
afterAll(() => getPool().end());
const read = (meterId: number, day: string, value: number, swap = false, who = clerk) => transact(who, (c) => book.addReading(c, { meterId, day, value, swap, note: "" }), NOW);
const enter = (over: object = {}) => transact(clerk, (c) => book.addEntry(c, { siteId: 1, factorKey: "diesel", day: "2026-05-05", amount: 1000, estimated: false, note: "", file: null, ...over }), NOW);

describe("a small ledger", () => {
  beforeEach(async () => { await wipe(); [boss, clerk, auditor] = (await seedBase()) as unknown as [User, User, User]; });

  it("refuses readings that cannot be", async () => {
    await read(1, "2026-01-01", 500);
    await expect(read(1, "2026-02-01", 400)).rejects.toThrow("The dial would run backwards");
    await read(1, "2026-03-01", 700);
    await expect(read(1, "2026-02-01", 800)).rejects.toThrow("The dial would run backwards"); // also between two others
    await expect(read(1, "2026-03-01", 700)).rejects.toThrow("already a reading");
    await expect(read(1, "2027-02-01", 900)).rejects.toThrow("cannot lie in the future");
    await expect(read(1, "2026-04-01", 1_000_000)).rejects.toThrow("This dial has 6 digits");
    await expect(read(1, "2026-04-01", 3, true)).rejects.toThrow("last value of the old device");
    await read(1, "2026-04-01", 800); await read(1, "2026-04-01", 3, true); await read(1, "2026-05-01", 13);
    await expect(read(1, "2026-06-01", 20, false, auditor)).rejects.toThrow("Your role");
    expect((await inventory(2026, NOW)).lines.filter((l) => !l.guessed).reduce((s, l) => s + l.amount, 0)).toBeCloseTo((300 + 10) * 40, 6);
  });

  it("counts a main meter once, whatever stands behind it", async () => {
    for (const [m, a, b] of [[1, 0, 100], [2, 0, 300], [3, 0, 900]] as const) { await read(m, "2026-01-01", a); await read(m, "2027-01-01", b); }
    const inv = await inventory(2026, NOW);
    expect(inv.scope[2]).toBeCloseTo(100 * 40 * 0.62, 6);
    expect(inv.gaps).toEqual([]);
  });

  it("fills missing days from the last twelve months, and says how much", async () => {
    await read(6, "2026-01-01", 0); await read(6, "2026-07-01", 181); // 20 kWh a day
    const inv = await inventory(2026, new Date("2026-08-31T06:00:00Z"));
    expect(inv.lines.reduce((s, l) => s + l.amount, 0)).toBeCloseTo((181 + 62) * 20, 6);
    expect(inv.lines.reduce((s, l) => s + l.guessed, 0)).toBeCloseTo(62 * 20, 6);
    expect(inv.gaps.map((g) => [g.month, g.days])).toEqual([["2026-07", 31], ["2026-08", 31]]);
  });

  it("does not take the same fuel from a meter and by hand", async () => {
    await expect(enter({ factorKey: "natural-gas" })).rejects.toThrow("It would be counted twice");
    await expect(enter({ factorKey: "grid-bd", siteId: 2 })).rejects.toThrow("Electricity comes from a meter");
    await enter();
    const inv = await inventory(2026, NOW);
    expect(inv.scope[1]).toBeCloseTo(2685.7, 0);
    expect(energy(inv).fuel.other).toBeCloseTo((1000 * 36.12) / 3600, 6);
  });

  it("lets certificates lower only the market figure, and never below zero", async () => {
    await read(6, "2026-01-01", 0); await read(6, "2027-01-01", 100); // 2,000 kWh
    await transact(boss, (c) => people.addCertificate(c, { ref: "C-1", source: "Park", year: 2026, kwh: 500 }));
    let inv = await inventory(2026, NOW);
    expect([inv.scope[2], inv.market].map(Math.round)).toEqual([1240, 930]);
    expect(energy(inv).electricity.other).toBeCloseTo(1.5, 9); expect(energy(inv).electricity.green).toBe(0.5);
    await transact(boss, (c) => people.addCertificate(c, { ref: "C-2", source: "Park", year: 2026, kwh: 9_000 }));
    inv = await inventory(2026, NOW);
    expect([inv.scope[2], inv.market].map(Math.round)).toEqual([1240, 0]);
    await expect(transact(boss, (c) => people.addCertificate(c, { ref: "C-1", source: "Park", year: 2025, kwh: 5 }))).rejects.toThrow("already been used, for 2026");
  });

  it("keeps old years when a factor gets a new edition", async () => {
    await enter({ day: "2025-05-05" }); await enter();
    const [old] = await db.select().from(factors).where(eq(factors.key, "diesel")), { id: _, ...rest } = old!, was = await inventory(2025, NOW);
    await transact(boss, (c) => people.addFactor(c, { ...rest, validFrom: "2026-01-01", co2: 2.5, source: "A newer table" }));
    expect((await inventory(2025, NOW)).total).toBe(was.total);
    expect((await inventory(2026, NOW)).total).toBeLessThan(was.total);
    await expect(transact(boss, (c) => people.addFactor(c, { ...rest, validFrom: "2026-01-01" }))).rejects.toThrow("already an edition");
    await expect(transact(boss, (c) => people.addFactor(c, { ...rest, validFrom: "2026-02-01", unit: "kg" }))).rejects.toThrow("has to keep its unit");
    await expect(db.update(factors).set({ co2: 0 })).rejects.toThrow();
  });

  it("shares a site among its products by effort, down to the last kilogram", async () => {
    await enter({ siteId: 2 });
    for (const [productId, amount] of [[2, 100], [3, 200]] as const) await transact(clerk, (c) => book.setOutput(c, { productId, month: "2026-05", amount }));
    const inv = await inventory(2026, NOW), made = await footprints(2026, inv), polo = made.find((p) => p.name === "Polo shirts")!, tee = made.find((p) => p.name === "T-shirts")!;
    expect(polo.each / tee.each).toBeCloseTo(1.6, 9);
    expect(polo.kg + tee.kg).toBeCloseTo(inv.total, 6);
  });

  it("checks bills against the dial, and takes no day twice", async () => {
    await read(6, "2026-01-01", 0); await read(6, "2026-03-01", 590);
    const bill = (no: string, from: string, to: string, amount: number, file: book.Upload = null) => transact(clerk, (c) => book.addBill(c, { meterId: 6, no, from, to, amount, cost: 1, file }), NOW);
    await bill("A", "2026-01-01", "2026-02-01", 6_200);
    await expect(bill("B", "2026-01-31", "2026-03-01", 1)).rejects.toThrow("Bill A already covers");
    await expect(bill("B", "2026-02-01", "2026-03-01", 1, { name: "x.pdf", data: Buffer.from("<html>").toString("base64") })).rejects.toThrow("Only PDF");
    await bill("B", "2026-02-01", "2026-03-01", 6_160, { name: "b.pdf", data: Buffer.from("%PDF-1.4 test").toString("base64") });
    await bill("C", "2026-03-01", "2026-04-01", 5);
    expect((await billChecks([6])).map((c) => [c.bill.no, c.gap === null ? null : Math.round(c.gap * 1000) / 1000])).toEqual([["C", null], ["B", 0.1], ["A", 0]]);
    expect((await db.select().from(bills)).find((b) => b.no === "B")!.fileId).toBe(1);
  });

  it("gives out a statement once, again only with a reason, and shows a forged one", async () => {
    await enter();
    const go = (year: number, reason = "", at = NOW, who = boss) => transact(who, (c) => give(c, year, reason), at);
    await expect(go(2027)).rejects.toThrow("is not over yet");
    await expect(go(2025)).rejects.toThrow("nothing in this year");
    await expect(go(2026, "", NOW, clerk)).rejects.toThrow("Your role");
    await go(2026);
    await expect(go(2026)).rejects.toThrow("Nothing has changed");
    await enter({ day: "2026-06-06" });
    await expect(go(2026)).rejects.toThrow("Say why");
    const two = await go(2026, "A delivery was missing");
    expect(two.version).toBe(2);
    expect([...(await verify()).values()]).toEqual([true, true]);
    await expect(db.update(statements).set({ reason: "x" })).rejects.toThrow();
    // Somebody with full access to the database can still change it, but not without being seen.
    await db.execute(sql`alter table statements disable trigger only_added`);
    await db.execute(sql`update statements set content = jsonb_set(content, '{tonnes,total}', '1') where version = 1`);
    await db.execute(sql`alter table statements enable trigger only_added`);
    expect([...(await verify()).values()]).toEqual([false, true]);
  });

  it("takes in tables whole or not at all", async () => {
    const take = (kind: "readings" | "hours" | "output" | "weather", text: string) => transact(clerk, (c) => takeTable(c, kind, text, 1), NOW);
    await expect(take("readings", "meter,day,value\nE-4410,2026-01-01,5\nE-4410,2026-02-30,9")).rejects.toThrow("Row 3 cannot be read");
    await expect(take("readings", "meter,day,value\nE-4410,2026-01-01,5\nX,2026-02-01,9")).rejects.toThrow("no meter X");
    expect(await db.select().from(readings)).toEqual([]);
    expect(await take("readings", "meter;day;value\ne-4410;2026-02-01;9\nE-4410;2026-01-01;৫")).toBe(2);
    expect(await take("output", "product,month,amount\nPolo shirts,2026-01,900")).toBe(1);
    expect(await take("weather", "day,mean\n2026-01-01,18.5\n2026-01-02,-3")).toBe(2);
    expect(await take("hours", "meter,time,amount\nE-4412,2026-01-01 05:00,12.5\nE-4412,2026-01-01T06:00,13")).toBe(2);
    await expect(take("hours", "meter,when,amount\nx,y,z")).rejects.toThrow('no column "time"');
  });
  it("keeps the past of a meter", async () => {
    await read(1, "2026-01-01", 1);
    const [one] = await db.select().from(meters).orderBy(asc(meters.id)), { id: _, ...rest } = one!;
    await expect(transact(boss, (c) => people.saveMeasure(c, { meterId: 1, name: "x", promised: 1, cost: 1, status: "done", since: null }))).rejects.toThrow("since when");
    await expect(transact(boss, (c) => book.saveMeter(c, { ...rest, multiplier: 1 }, 1))).rejects.toThrow("would rewrite the past");
    await expect(transact(boss, (c) => book.saveMeter(c, { ...rest, parentId: 6 }, 1))).rejects.toThrow("same site");
    await transact(boss, (c) => book.saveMeter(c, { ...rest, name: "Renamed" }, 1));
  });
});

const LATE = new Date("2026-12-28T06:00:00Z");
describe("three years of the demo", () => {
  beforeAll(async () => { await wipe(); await seedDemo(LATE); });
  it("learns what is normal and finds what each measure really saved", async () => {
    const all = await db.select().from(meters), list = await db.select().from(measures).orderBy(asc(measures.id));
    const of = async (n: number) => proof(list[n]!, all.find((m) => m.id === list[n]!.meterId)!);
    const boiler = (await of(0))!, led = (await of(2))!, paint = (await of(3))!;
    expect(boiler.trusted).toBe(true);
    expect(boiler.aYear).toBeGreaterThan(95_000); expect(boiler.aYear).toBeLessThan(130_000);
    expect(Math.abs(led.aYear - 12 * 6_300)).toBeLessThan(led.unsure * 3); // the demo was made with 6,300 kWh a month
    expect(Math.abs(paint.aYear)).toBeLessThan(paint.unsure * 3); // and with a paint that does nothing
    expect((await normal(all.find((m) => m.name === "Air conditioning")!))!.drivers).toEqual(["heat"]);
  });
  it("notices what is wrong, and nothing else", async () => {
    expect((await notices(LATE)).map((n) => [n.kind, n.meter])).toEqual([["due", "Air conditioning"], ["bill", "Main supply, sewing"], ["odd", "Compressed air"]]);
  });
  it("sees the load that never sleeps", async () => { const r = (await rhythm(3))!; expect(r.base).toBeGreaterThan(20); expect(r.base).toBeLessThan(28); expect(r.share).toBeGreaterThan(0.45); expect(await rhythm(1)).toBeNull(); });
  it("adds up the same in every view", async () => {
    const inv = await inventory(2025, LATE), d = await draft(2025, LATE), [one, two] = [await inventory(2025, LATE, 1), await inventory(2025, LATE, 2)];
    expect(bySource(inv).reduce((s, r) => s + r.kg, 0)).toBeCloseTo(inv.total, 4);
    expect(one.total + two.total).toBeCloseTo(inv.total, 4);
    expect(d.sources.reduce((s, r) => s + r.tonnes, 0)).toBeCloseTo(d.tonnes.total, 1);
    expect(d.targets[0]!.goal).toBeCloseTo(d.targets[0]!.base * 0.58, 2);
    expect([...(await verify()).values()]).toEqual([true, true, true]);
  });
});
