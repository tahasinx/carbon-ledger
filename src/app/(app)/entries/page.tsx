import { and, asc, desc, eq, gte, inArray, lt } from "drizzle-orm";
import { Paperclip, Trash2 } from "lucide-react";
import { Do } from "@/components/act";
import { EntryForm } from "@/components/book-forms";
import { Head, KIND, Years } from "@/components/ui";
import { entries, files, getDb, meters, sites } from "@/db";
import { perUnit, validOn } from "@/lib/carbon";
import { isoDate } from "@/lib/format";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { yearFrom } from "@/lib/year";
import { allFactors, theCompany } from "@/services/inventory";

export const generateMetadata = pageTitle("Other sources");
export default async function Entries({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const user = await allow("read"), { t, n, date, tonnes } = await getI18n(), { year, first, last } = await yearFrom((await searchParams).year), db = getDb();
  const [list, places, factors, house, dials] = await Promise.all([db.select().from(entries).where(and(gte(entries.day, `${year}-01-01`), lt(entries.day, `${year + 1}-01-01`))).orderBy(desc(entries.day), desc(entries.id)), db.select().from(sites).where(eq(sites.active, true)).orderBy(asc(sites.id)), allFactors(), theCompany(), db.select().from(meters)]);
  const ids = list.flatMap((e) => e.fileId ?? []), papers = ids.length ? await db.select({ id: files.id, name: files.name }).from(files).where(inArray(files.id, ids)) : [], manage = can(user, "manage");
  // One choice for each factor. Electricity has meters.
  const newest = [...new Map(factors.map((f) => [f.key, f])).values()].filter((f) => f.kind !== "grid" && f.kind !== "solar" && !(places.length > 0 && places.every((s) => dials.some((d) => d.active && d.siteId === s.id && d.factorKey === f.key)))).sort((a, b) => a.scope - b.scope);
  return <><Head title={t("Other sources")} lead={t("Everything without a meter: fuel by the litre, gas that was refilled, transport, waste.")}><Years year={year} first={first} last={last} path="/entries" label={t("Year")} /></Head>
    {can(user, "record") && places.length > 0 && <section className="card"><EntryForm sites={places} today={isoDate(new Date())} factors={newest.map((f) => ({ key: f.key, name: f.name, unit: f.unit, group: KIND[f.kind] }))} /></section>}
    {list.length === 0 ? <p className="empty">{t("Nothing in this year.")}</p> : <div className="scroll"><table className="list"><thead><tr><th>{t("Day")}</th><th>{t("What")}</th><th>{t("Note")}</th><th className="num">{t("Amount")}</th><th className="num">{t("Tonnes of CO2e")}</th><th /></tr></thead><tbody>{list.map((e) => { const f = validOn(factors, e.factorKey, e.day)!, paper = papers.find((p) => p.id === e.fileId); return <tr key={e.id}><td>{date(e.day)}</td><td><i className={`key s${f.scope}`} />{t(f.name)}<small>{places.find((s) => s.id === e.siteId)?.name}</small></td><td>{e.note || "–"}{e.estimated && <small>{t("Estimated")}</small>}</td><td className="num">{n(e.amount)} {t(f.unit)}</td><td className="num">{tonnes(e.amount * perUnit(f, house.warming))}</td><td className="end">{paper && <a className="btn quiet square" target="_blank" href={`/api/files/${paper.id}`}><Paperclip aria-label={paper.name} /></a>}{manage && <Do job="dropEntry" input={e.id} className="btn quiet square" ask={t("Remove it?")}><Trash2 aria-label={t("Remove the entry of {day}", { day: { date: e.day } })} /></Do>}</td></tr>; })}</tbody></table></div>}</>;
}
