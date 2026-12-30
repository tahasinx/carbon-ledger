import { sql } from "drizzle-orm";
import { company, factors, getDb, hours, measures, meters, output, products, sites, users, weather } from ".";
import { hashPassword } from "@/lib/crypto";
import { firstOf, lengthOf, monthOf, monthsBetween, plus, toMs } from "@/lib/dates";
import { isoDate } from "@/lib/format";
import type { User } from "@/lib/permissions";
import { transact } from "@/services/context";
import * as book from "@/services/meters";
import * as people from "@/services/people";
import { give } from "@/services/report";
import { DEMO_PASSWORD, DEMO_USERS } from "./demo-accounts";
import { FACTORS } from "./factors";

/** The same numbers every time, so that the demo and its pictures do not change. */
function dice(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; }; }
export async function wipe() {
  await getDb().execute(sql`truncate users, api_keys, company, sites, factors, meters, readings, hours, files, bills, entries, certificates, products, output, weather, targets, measures, statements, counters, log restart identity cascade`);
}
/** Middle temperatures of the months in Dhaka, roughly, in degrees. The days in the demo are made up around them. */
const WARM = [18.6, 21.9, 26.3, 28.4, 28.7, 28.9, 28.7, 28.8, 28.6, 27.2, 23.8, 19.9];

/** People, sites, factors and meters, without a single reading. */
export async function seedBase() {
  const db = getDb(), hash = hashPassword(DEMO_PASSWORD);
  const who = await db.insert(users).values(DEMO_USERS.map((u) => ({ ...u, passwordHash: hash }))).returning();
  await db.insert(company).values({ name: "Shitalakkhya Knitwear Ltd", warming: "AR6", currency: "BDT", coolingBase: 24 });
  await db.insert(factors).values(FACTORS);
  await db.insert(sites).values([{ name: "Dye house", place: "Gazipur" }, { name: "Sewing plant", place: "Savar" }]);
  await db.insert(meters).values([
    { siteId: 1, name: "Main supply, dye house", number: "E-4410", factorKey: "grid-bd", multiplier: 40, digits: 6 },
    { siteId: 1, name: "Dyeing machines", number: "E-4411", factorKey: "grid-bd", parentId: 1, multiplier: 10, digits: 6 },
    { siteId: 1, name: "Compressed air", number: "E-4412", factorKey: "grid-bd", parentId: 1, digits: 7 },
    { siteId: 1, name: "Boiler house gas", number: "G-118", factorKey: "natural-gas", digits: 8 },
    { siteId: 1, name: "Solar roof", number: "PV-1", factorKey: "solar", digits: 7 },
    { siteId: 2, name: "Main supply, sewing", number: "E-7702", factorKey: "grid-bd", multiplier: 20, digits: 6 },
    { siteId: 2, name: "Air conditioning", number: "E-7703", factorKey: "grid-bd", parentId: 6, digits: 7 },
  ]);
  await db.insert(products).values([{ siteId: 1, name: "Dyed knit fabric", unit: "kg", share: 1 }, { siteId: 2, name: "Polo shirts", unit: "pcs", share: 1.6 }, { siteId: 2, name: "T-shirts", unit: "pcs", share: 1 }]);
  return who;
}

/** Three years of an invented knitwear maker, through the same services the app uses. */
export async function seedDemo(now = new Date()) {
  const db = getDb(), roll = dice(21), [boss, sohel] = (await seedBase()) as unknown as [User, User, User];
  const today = isoDate(now), year = Number(today.slice(0, 4)) - 2, months = monthsBetween(`${year}-01`, monthOf(today)), noise = (s: number) => 1 + (roll() + roll() + roll() - 1.5) * s;
  const days = Array.from({ length: Math.round((toMs(today) - toMs(`${year}-01-01`)) / 86_400_000) }, (_, i) => plus(`${year}-01-01`, i));
  const mean = new Map(days.map((d) => [d, WARM[Number(d.slice(5, 7)) - 1]! + (roll() - 0.5) * 4]));
  for (const siteId of [1, 2]) await db.insert(weather).values(days.map((day) => ({ siteId, day, mean: Math.round((mean.get(day)! + (siteId === 2 ? 0.3 : 0)) * 10) / 10 })));
  const hot = (m: string) => days.filter((d) => monthOf(d) === m).reduce((s, d) => s + Math.max(0, mean.get(d)! - 24), 0);
  const solarFrom = `${year + 1}-07`, boilerFrom = `${year + 1}-04`, ledFrom = `${year + 1}-09`;
  const dial = [2104.2, 81_200, 1_204_300, 40_118_000, 0, 3310.5, 610_000], at = (day: string, h = 5) => new Date(`${day}T${String(h).padStart(2, "0")}:00:00Z`);
  const read = (i: number, day: string) => transact(sohel, (c) => book.addReading(c, { meterId: i + 1, day, value: Math.round(dial[i]! * 10) / 10, swap: false, note: "" }), at(day));
  const entry = (siteId: number, factorKey: string, day: string, amount: number, note = "", estimated = false) => transact(sohel, (c) => book.addEntry(c, { siteId, factorKey, day, amount, estimated, note, file: null }), at(day, 9));
  for (const i of [0, 1, 2, 3, 5, 6]) await read(i, `${year}-01-01`);

  for (const m of months) {
    const next = plus(firstOf(m), lengthOf(m)), full = next <= today, part = full ? 1 : 0, season = 1 + 0.12 * Math.sin(((Number(m.slice(5)) - 3) / 12) * 2 * Math.PI);
    if (!full) break;
    const fabric = Math.round(96_000 * season * noise(0.16)), polo = Math.round(92_000 * season * noise(0.2)), tee = Math.round(148_000 * season * noise(0.2)), warm = hot(m), work = polo * 1.6 + tee;
    await db.insert(output).values([{ productId: 1, month: m, amount: fabric }, { productId: 2, month: m, amount: polo }, { productId: 3, month: m, amount: tee }]);
    const sun = m >= solarFrom ? 41_000 * (1 - 0.22 * Math.cos(((Number(m.slice(5)) - 4) / 12) * 2 * Math.PI + Math.PI)) * noise(0.1) : 0;
    const last = m === monthOf(plus(firstOf(monthOf(today)), -1)), odd = last ? 1.17 : 1;
    const use = [(58_000 + 1.32 * fabric + 85 * warm) * noise(0.035) - sun, (14_000 + 0.9 * fabric) * noise(0.04), (21_000 + 0.1 * fabric) * noise(0.03) * odd, (8_200 + 0.61 * fabric) * noise(0.035) * (m >= boilerFrom ? 0.865 : 1), sun, (26_000 + 0.1 * work + 95 * warm) * noise(0.03) - (m >= ledFrom ? 6_300 : 0), (2_600 + 92 * warm) * noise(0.05)];
    const scale = [40, 10, 1, 1, 1, 20, 1];
    use.forEach((u, i) => { dial[i]! += (u / scale[i]!) * part; });
    if (m === solarFrom) await transact(sohel, (c) => book.addReading(c, { meterId: 5, day: firstOf(m), value: 0, swap: false, note: "" }), at(firstOf(m)));
    // The air conditioning meter has been forgotten for two months.
    for (let i = 0; i < 7; i++) if ((i !== 4 || m >= solarFrom) && !(i === 6 && next > plus(today, -70))) await read(i, next);
    if (m === `${year + 1}-10`) { dial[1] = 12; await transact(sohel, (c) => book.addReading(c, { meterId: 2, day: next, value: 12, swap: true, note: "New device after a short circuit" }), at(next, 7)); }
    for (const [i, price] of [[0, 10.9], [3, 40], [5, 10.9]] as const) {
      const wrong = i === 5 && m === months.at(-4) ? 1.071 : noise(0.004), amount = Math.round(use[i]! * wrong);
      await transact(sohel, (c) => book.addBill(c, { meterId: i + 1, no: `${["D", "", "", "T", "", "D"][i]}-${m.replace("-", "")}`, from: firstOf(m), to: next, amount, cost: Math.round(amount * price), file: null }), at(next, 8));
    }
    const mid = plus(firstOf(m), 14);
    // One delivery of diesel was forgotten in the first year. It is the reason for the second version of that statement.
    if (m !== `${year}-08`) await entry(1, "diesel", mid, Math.round(3_400 * noise(0.5)), "Generator, dye house");
    await entry(2, "diesel", mid, Math.round(1_500 * noise(0.6)), "Generator, sewing");
    await entry(2, "truck", plus(mid, 6), Math.round((((polo * 0.24 + tee * 0.16) / 1000) * 262) / 10) * 10, "Savar to Chattogram");
    await entry(2, "ship", plus(mid, 6), Math.round(((polo * 0.24 + tee * 0.16) / 1000) * 14_600), "Chattogram to Hamburg, distance estimated", true);
    await entry(2, "landfill", plus(mid, 10), Math.round(work * 0.000031 * 10) / 10, "Cutting waste that nobody bought");
    if (m.endsWith("-05")) { await entry(2, "r410a", mid, 6 + Math.floor(roll() * 5), "Refilled at the yearly service"); await entry(1, "r134a", mid, 2, "Chiller"); }
    if (m === `${year + 1}-01`) {
      await transact(boss, (c) => people.saveTarget(c, { name: "Science-based path", baseYear: year, year: year + 6, cut: 0.42, scopes: "12" }), at(`${year + 1}-02-10`));
      await transact(boss, (c) => give(c, year, ""), at(`${year + 1}-02-12`));
      await entry(1, "diesel", `${year}-08-15`, 3_150, "Generator, dye house. Invoice found later");
      await transact(boss, (c) => give(c, year, "An invoice for 3,150 litres of diesel from August was missing."), at(`${year + 1}-03-03`));
    }
    if (m === `${year + 2}-01`) {
      await transact(boss, (c) => people.addCertificate(c, { ref: `IREC-BD-${year + 1}-0418`, source: "Solar park, Feni", year: year + 1, kwh: 240_000 }), at(`${year + 2}-02-01`));
      await transact(boss, (c) => give(c, year + 1, ""), at(`${year + 2}-02-16`));
    }
  }
  if (monthOf(today) >= `${year + 1}-07`) await db.insert(measures).values([
    { meterId: 4, name: "Return condensate to the boiler", promised: 110_000, cost: 1_850_000, status: "done", since: `${boilerFrom}-01` },
    { meterId: 1, name: "Solar roof, 380 kW", promised: 480_000, cost: 31_000_000, status: "done", since: `${solarFrom}-01` },
    { meterId: 6, name: "LED light on the sewing floors", promised: 78_000, cost: 1_400_000, status: "done", since: `${ledFrom}-01` },
    { meterId: 7, name: "White paint on the roof", promised: 24_000, cost: 420_000, status: "done", since: `${year + 1}-06-01` },
    { meterId: 3, name: "Find and close leaks in the compressed air", promised: 62_000, cost: 250_000, status: "planned" },
    { meterId: 2, name: "Reuse heat from the dye bath", promised: 90_000, cost: 5_200_000, status: "idea" },
  ]);
  // The compressor meter remembers every hour. It never sleeps, and that is the point.
  const rows: { day: string; hour: number; amount: number }[] = [];
  for (const day of days.slice(-70)) for (let hour = 0; hour < 24; hour++) {
    const friday = new Date(toMs(day)).getUTCDay() === 5, shift = !friday && hour >= 6 && hour < 22;
    rows.push({ day, hour, amount: Math.round((shift ? 58 + 6 * Math.sin((hour - 6) / 2.6) : friday ? 24 : 27) * noise(0.1) * 10) / 10 });
  }
  await transact(sohel, (c) => book.addHours(c, 3, rows));
}
