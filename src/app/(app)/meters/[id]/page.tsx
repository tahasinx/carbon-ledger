import { asc, eq } from "drizzle-orm";
import { Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Do } from "@/components/act";
import { Normal, Rhythm } from "@/components/charts";
import { MeterDialog, QuickRead } from "@/components/meter-forms";
import { Head } from "@/components/ui";
import { getDb, measures, meters, sites } from "@/db";
import { isoDate } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { toId } from "@/lib/params";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { normal, rhythm } from "@/services/analysis";
import { allFactors } from "@/services/inventory";
import { readingsOf, stretchesOf } from "@/services/meters";

export default async function Meter({ params }: { params: Promise<{ id: string }> }) {
  const user = await allow("read"), { t, n, date, percent, monthName, year } = await getI18n(), db = getDb(), [all, places, factors] = await Promise.all([db.select().from(meters).orderBy(asc(meters.id)), db.select().from(sites), allFactors()]);
  const id = toId((await params).id), x = all.find((q) => q.id === id);
  if (!x) notFound();
  const [list, model, beat, done] = await Promise.all([readingsOf(id), normal(x), rhythm(id), db.select().from(measures).where(eq(measures.meterId, id))]);
  const parts = stretchesOf(x, list), f = factors.find((q) => q.key === x.factorKey)!, manage = can(user, "manage"), names = new Map(factors.map((q) => [q.key, q])), when = (m: string) => `${monthName(`${m}-15`)} ${year(Number(m.slice(0, 4)))}`;
  const say = (v: number) => n(v);
  return <><Link className="back" href="/meters">{t("Meters")}</Link><Head title={x.name} lead={<>{x.number}, {places.find((s) => s.id === x.siteId)!.name}, {t(f.name)}{x.parentId && <>. {t("Stands behind {name}, which is what counts.", { name: all.find((q) => q.id === x.parentId)!.name })}</>}</>}>{manage && <MeterDialog meter={x} sites={places} mains={all.filter((q) => q.parentId === null)} factors={[...names.values()].filter((q) => ["grid", "solar", "fuel", "heat"].includes(q.kind)).map((q) => ({ key: q.key, name: q.name }))} />}</Head>
    {can(user, "record") && x.active && <section className="card"><h2>{t("New reading")}</h2><QuickRead wide meter={{ id, name: x.name }} today={isoDate(new Date())} last={list.at(-1)?.value ?? null} /></section>}
    {x.factorKey !== "solar" && <section className="card"><h2>{t("Is this use normal?")}</h2>{!model ? <p className="soft">{t("This needs nine full months of readings, and the output or the weather of the site for the same months.")}</p> : <><Normal points={model.months} unit={t(f.unit)} marks={done.filter((q) => q.status === "done" && q.since).map((q) => ({ month: q.since!.slice(0, 7), name: q.name }))} />
      <p>{t("Normal, learned from {from} to {to}:", { from: when(model.learned[0]), to: when(model.learned[1]) })} <b>{say(Math.round(model.fit.coefficients[0]!))} {t(f.unit)}</b> {t("a month, always")}{model.drivers.map((d, i) => <span key={d}>, + <b>{say(model.fit.coefficients[i + 1]!)}</b> {d === "made" ? t("for each piece or kilogram made") : t("for each degree day of heat")}</span>)}.</p>
      <p className="soft">{t("Output and heat explain {r2} of the ups and downs. Single months scatter by {cv}.", { r2: percent(model.fit.r2), cv: percent(model.fit.cv) })}</p>{!model.trusted && <p className="said warn"><TriangleAlert />{t("That is too loose to judge single months by. Look for something else that drives this meter.")}</p>}</>}</section>}
    <div className="two">{beat && <section className="card"><h2>{t("When it runs")}</h2><Rhythm cells={beat.cells} peak={beat.peak} /><p>{t("{base} kW never go away. That is {share} of all it uses, also at night and on the day off.", { base: Math.round(beat.base), share: percent(beat.share) })}</p><p className="soft">{t("Hourly values from {from} to {to}", { from: { date: beat.from }, to: { date: beat.to } })}</p></section>}
      <section className="card"><h2>{t("Readings")}</h2>{list.length === 0 ? <p className="soft">{t("Has never been read")}</p> : <div className="scroll tall"><table><thead><tr><th>{t("Day")}</th><th className="num">{t("Dial")}</th><th className="num">{t("Used since the last one")}</th><th /></tr></thead><tbody>{[...list].reverse().map((r) => { const s = parts.find((p) => p.to === r.day); return <tr key={r.id}><td>{date(r.day)}{(r.swap || r.note) && <small>{r.swap && t("New device")}{r.swap && r.note && ". "}{r.note}</small>}</td><td className="num">{n(r.value)}</td><td className="num">{!r.swap && s ? `${n(Math.round(s.amount))} ${t(f.unit)}` : "–"}</td><td>{manage && <Do job="dropReading" input={r.id} className="btn quiet square" ask={t("Remove it?")}><Trash2 aria-label={t("Remove the reading of {day}", { day: { date: r.day } })} /></Do>}</td></tr>; })}</tbody></table></div>}</section></div></>;
}
