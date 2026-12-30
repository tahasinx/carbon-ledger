import { asc } from "drizzle-orm";
import { CircleCheck, CircleSlash, Hourglass, TrendingUp } from "lucide-react";
import Link from "next/link";
import { FormDialog } from "@/components/plan-forms";
import { Head } from "@/components/ui";
import { getDb, measures, meters } from "@/db";
import { perUnit, validOn } from "@/lib/carbon";
import { isoDate } from "@/lib/format";
import { k } from "@/lib/i18n";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { proof } from "@/services/analysis";
import { allFactors, theCompany } from "@/services/inventory";

export const generateMetadata = pageTitle("Measures");
const STATUS = { idea: k("Idea"), planned: k("Planned"), done: k("Done"), dropped: k("Dropped") };
export default async function Measures() {
  const user = await allow("read"), { t, n, date, tonnes } = await getI18n(), db = getDb(), [list, dials, factors, house] = await Promise.all([db.select().from(measures).orderBy(asc(measures.id)), db.select().from(meters).orderBy(asc(meters.id)), allFactors(), theCompany()]);
  const rows = await Promise.all(list.map(async (x) => { const meter = dials.find((d) => d.id === x.meterId)!; return { x, meter, factor: validOn(factors, meter.factorKey, isoDate(new Date()))!, real: await proof(x, meter) }; })), manage = can(user, "manage");
  const fields = [{ key: "name", label: t("What is done?") }, { key: "meterId", label: t("Which meter should show it?"), options: dials.map((d) => [String(d.id), d.name] as [string, string]) }, { key: "promised", label: t("Promised saving a year, in units of the meter"), kind: "decimal" as const, half: true }, { key: "cost", label: t("Cost, in {currency}", { currency: house.currency }), kind: "decimal" as const, half: true }, { key: "status", label: t("State"), options: Object.entries(STATUS).map(([v, l]) => [v, t(l)] as [string, string]), half: true }, { key: "since", label: t("Works since"), kind: "date" as const, optional: true, half: true }];
  const order = ["done", "planned", "idea", "dropped"], top = Math.max(1, ...rows.map((r) => Math.max(r.x.promised, r.real?.aYear ?? 0) * perUnit(r.factor, house.warming)));
  return <><Head title={t("Measures")} lead={t("What was promised, and what the meter says it really saved, with output and heat taken into account.")}>{manage && dials.length > 0 && <FormDialog job="saveMeasure" title={t("Add measure")} button={t("Add measure")} start={{ name: "", meterId: String(dials[0]!.id), promised: "", cost: "", status: "idea", since: "" }} fields={fields} />}</Head>
    {rows.length === 0 ? <p className="empty">{t("No measures yet.")}</p> : <ul className="measures">{rows.sort((a, b) => order.indexOf(a.x.status) - order.indexOf(b.x.status)).map(({ x, meter, factor, real }) => { const kg = perUnit(factor, house.warming), unit = t(factor.unit), share = real && x.promised ? real.aYear / x.promised : null, nothing = real && Math.abs(real.aYear) <= real.unsure, worse = real && real.aYear < -real.unsure; return <li key={x.id} className={`card ${x.status === "dropped" ? "faded" : ""}`}><header><div><h2>{x.name}</h2><p className="soft"><Link href={`/meters/${meter.id}`}>{meter.name}</Link>. {t(STATUS[x.status])}{x.since && `, ${t("since {date}", { date: date(x.since) })}`}</p></div>{manage && <FormDialog job="saveMeasure" icon="edit" title={x.name} button={t("Edit")} shape={{ id: x.id }} start={{ name: x.name, meterId: String(x.meterId), promised: String(x.promised), cost: String(x.cost), status: x.status, since: x.since ?? "" }} fields={fields} />}</header>
      <div className="against"><div><span>{t("Promised")}</span><i className="promise" style={{ width: `${((x.promised * kg) / top) * 100}%` }} /><b>{n(Math.round(x.promised))} {unit}</b></div>{x.status === "done" && <div><span>{t("Measured")}</span><i className={nothing || worse ? "none" : "real"} style={{ width: `${(Math.max(0, (real?.aYear ?? 0) * kg) / top) * 100}%` }} /><b>{real ? `${n(Math.round(real.aYear))} ± ${n(Math.round(real.unsure))} ${unit}` : "–"}</b></div>}</div>
      {x.status !== "done" ? <p className="soft">{t("Would save about {n} t of CO2e a year.", { n: tonnes(x.promised * kg) })}</p> : !real ? <p className="soft"><Hourglass aria-hidden />{t("There are not enough full months before and after it to tell.")}</p> : nothing ? <p className="bad"><CircleSlash aria-hidden />{t("The meter shows no saving that could not be chance.")}</p> : worse ? <p className="bad"><TrendingUp aria-hidden />{t("The meter uses more than before, by {n} {unit} a year.", { n: Math.round(-real.aYear), unit })}</p> : <p className="good"><CircleCheck aria-hidden />{t("{n} t of CO2e a year, {share} of the promise, seen over {months} months.", { n: tonnes(real.aYear * kg), share: `${n(Math.round(share! * 100))}%`, months: n(real.months) })}</p>}{real && !real.trusted && <p className="soft">{t("The model of this meter is loose. Take the figure with care.")}</p>}</li>; })}</ul>}</>;
}
