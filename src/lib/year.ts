import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { isoDate } from "./format";
/** The years that hold anything, and the one that was asked for. */
export async function yearFrom(asked: string | undefined, now = new Date()) {
  const last = Number(isoDate(now).slice(0, 4)), { rows } = await getDb().execute<{ day: string | null }>(sql`select least((select min(day) from readings), (select min(day) from entries))::text as day`), first = Math.min(last, Number(rows[0]?.day?.slice(0, 4) ?? last));
  const wish = Number(asked);
  return { first, last, year: Number.isInteger(wish) && wish >= first && wish <= last ? wish : last };
}
