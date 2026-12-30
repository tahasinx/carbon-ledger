import { eq } from "drizzle-orm";
import { meters, products } from "@/db";
import { readCsv } from "@/lib/csv";
import { RuleError } from "@/lib/errors";
import { toLatin } from "@/lib/i18n";
import { m } from "@/lib/i18n/message";
import { need, type Ctx } from "./context";
import { addHours, addReading, setOutput, setWeather } from "./meters";

export type Table = "readings" | "hours" | "output" | "weather";
export const COLUMNS: Record<Table, string[]> = { readings: ["meter", "day", "value"], hours: ["meter", "time", "amount"], output: ["product", "month", "amount"], weather: ["day", "mean"] };
const DAY = /^\d{4}-\d{2}-\d{2}$/, valid = (day: string) => DAY.test(day) && !Number.isNaN(Date.parse(day)) && new Date(day).toISOString().startsWith(day);

/** Takes in a whole table or nothing of it, and names the row that is wrong. */
export async function takeTable(ctx: Ctx, kind: Table, text: string, siteId: number) {
  need(ctx, "record");
  const [head, ...rows] = readCsv(text), at = COLUMNS[kind].map((c) => head?.findIndex((h) => h.toLowerCase() === c) ?? -1);
  const lacks = COLUMNS[kind][at.indexOf(-1)];
  if (lacks) throw new RuleError(m("The table has no column \"{column}\".", { column: lacks }));
  if (!rows.length) throw new RuleError("The table has no rows.");
  const wrong = (n: number) => new RuleError(m("Row {n} cannot be read. Days look like 2026-03-31, numbers like 1234.5.", { n: n + 2 }));
  const amount = (s: string, n: number) => { const v = Number(toLatin(s)); if (s === "" || !Number.isFinite(v)) throw wrong(n); return v; };
  const known = new Map((await ctx.tx.select().from(meters)).map((x) => [x.number.toLowerCase(), x.id]));
  const meter = (s: string) => { const id = known.get(s.toLowerCase()); if (!id) throw new RuleError(m("There is no meter {number}.", { number: s || "?" })); return id; };
  const cells = rows.map((r) => at.map((i) => r[i] ?? ""));
  if (kind === "readings") {
    const list = cells.map(([a, day, v], n) => { if (!valid(day!) || amount(v!, n) < 0) throw wrong(n); return { meterId: meter(a!), day: day!, value: amount(v!, n), swap: false, note: "" }; });
    for (const r of list.sort((x, y) => x.day.localeCompare(y.day))) await addReading(ctx, r);
  } else if (kind === "hours") {
    const by = new Map<number, { day: string; hour: number; amount: number }[]>();
    cells.forEach(([a, time, v], n) => {
      const [, day, hour] = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}):00/.exec(time!) ?? [];
      if (!day || !valid(day) || Number(hour) > 23 || amount(v!, n) < 0) throw wrong(n);
      const id = meter(a!); (by.get(id) ?? by.set(id, []).get(id)!).push({ day, hour: Number(hour), amount: amount(v!, n) });
    });
    for (const [id, list] of by) await addHours(ctx, id, list);
  } else if (kind === "weather") {
    const list = cells.map(([day, v], n) => { const mean = amount(v!, n); if (!valid(day!) || mean < -60 || mean > 60) throw wrong(n); return { day: day!, mean }; });
    await setWeather(ctx, siteId, list);
  } else for (const [n, [a, month, v]] of cells.entries()) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month!) || amount(v!, n) < 0) throw wrong(n);
    const [p] = await ctx.tx.select().from(products).where(eq(products.name, a!));
    if (!p) throw new RuleError(m("There is no product {name}.", { name: a || "?" }));
    await setOutput(ctx, { productId: p.id, month: month!, amount: amount(v!, n) });
  }
  return rows.length;
}
