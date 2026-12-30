import { asc, sql } from "drizzle-orm";
import Link from "next/link";
import { MeterDialog, QuickRead, TakeTable } from "@/components/meter-forms";
import { Head } from "@/components/ui";
import { getDb, meters, readings, sites } from "@/db";
import { daysBetween } from "@/lib/dates";
import { isoDate } from "@/lib/format";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { allFactors } from "@/services/inventory";

export const generateMetadata = pageTitle("Meters");
export default async function Meters() {
  const user = await allow("read"), { t, n, date } = await getI18n(), db = getDb(), today = isoDate(new Date());
  const [all, places, last, factors] = await Promise.all([db.select().from(meters).orderBy(asc(meters.id)), db.select().from(sites).orderBy(asc(sites.id)), db.selectDistinctOn([readings.meterId]).from(readings).orderBy(readings.meterId, sql`${readings.day} desc, ${readings.swap} desc`), allFactors()]);
  const record = can(user, "record"), manage = can(user, "manage"), names = new Map(factors.map((f) => [f.key, f])), choices = [...names.values()].filter((f) => ["grid", "solar", "fuel", "heat"].includes(f.kind)).map((f) => ({ key: f.key, name: f.name }));
  const row = (x: (typeof all)[number], inner: boolean) => { const r = last.find((l) => l.meterId === x.id), late = r ? daysBetween(r.day, today) > x.everyDays + 5 : true, f = names.get(x.factorKey)!; return <li key={x.id} className={`${inner ? "inner" : ""}${x.active ? "" : " faded"}`}><div><Link href={`/meters/${x.id}`}><b>{x.name}</b></Link><small>{x.number}, {t(f.name)}</small></div><span className="last"><b>{r ? n(r.value) : "–"}</b><small className={late && x.active ? "bad" : ""}>{r ? date(r.day) : t("Has never been read")}</small></span>{record && x.active && <QuickRead meter={{ id: x.id, name: x.name }} today={today} last={r?.value ?? null} />}</li>; };
  return <><Head title={t("Meters")} lead={t("Read them on the same day each month. What lies between is worked out.")}>{record && places.length > 0 && <TakeTable sites={places} />}{manage && <MeterDialog sites={places} factors={choices} mains={all.filter((x) => x.parentId === null)} />}</Head>
    {all.length === 0 && <p className="empty">{t("No meters yet.")}</p>}{places.map((s) => { const mine = all.filter((x) => x.siteId === s.id); return mine.length > 0 && <section key={s.id} className="card"><h2>{s.name}, {s.place}</h2><ul className="rows meters">{mine.filter((x) => x.parentId === null).flatMap((x) => [row(x, false), ...mine.filter((y) => y.parentId === x.id).map((y) => row(y, true))])}</ul></section>; })}</>;
}
