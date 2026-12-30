import { CircleCheck, FileDown, FileText } from "lucide-react";
import Link from "next/link";
import { Stacked } from "@/components/charts";
import { Counter } from "@/components/counter";
import { NoticeRow } from "@/components/notice";
import { SCOPE, Years } from "@/components/ui";
import { monthsOf } from "@/lib/dates";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { allow } from "@/lib/session";
import { yearFrom } from "@/lib/year";
import { notices } from "@/services/analysis";
import { bySource, inventory, theCompany } from "@/services/inventory";

export const generateMetadata = pageTitle("Overview");
export default async function Overview({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  await allow("read");
  const { t, n, year: yr, tonnes, percent, date } = await getI18n(), { year, first, last } = await yearFrom((await searchParams).year);
  const [inv, before, house, alerts] = await Promise.all([inventory(year), year > first ? inventory(year - 1) : null, theCompany(), notices()]);
  const months = monthsOf(year), of = (i: typeof inv, m: string, s?: number) => i.lines.filter((l) => l.month === m && (s === undefined || l.scope === s)).reduce((a, l) => a + l.kg, 0) / 1000;
  const done = months.filter((m) => `${m}-01` < inv.until), then = before ? done.reduce((s, m) => s + of(before, `${year - 1}${m.slice(4)}`), 0) * 1000 : 0, change = then ? (inv.total - then) / then : null;
  const rows = bySource(inv), most = rows[0]?.kg ?? 1, guessed = inv.total ? inv.lines.reduce((s, l) => s + (l.amount ? (l.kg * l.guessed) / l.amount : 0), 0) / inv.total : 0;
  return <><header className="head"><div><h1>{house.name}</h1></div><Years year={year} first={first} last={last} path="/overview" label={t("Year")} /></header>
    <section className="dial"><div><Counter tonnes={inv.total / 1000} label={t("Tonnes of CO2e in {year}", { year: yr(year) })} /><p>{t("tonnes of CO2e")}{inv.until < `${year + 1}-01-01` && `, ${t("until {date}", { date: date(new Date(Date.parse(inv.until) - 43_200_000)) })}`}</p>{change !== null && <p className={change < 0 ? "good" : "bad"}>{change < 0 ? t("{n} less than in the same months of {year}", { n: percent(-change), year: yr(year - 1) }) : t("{n} more than in the same months of {year}", { n: percent(change), year: yr(year - 1) })}</p>}</div>
      <dl>{([1, 2, 3] as const).map((s) => <div key={s}><dt><i className={`key s${s}`} />{t("Scope {n}", { n: s })}</dt><dd>{tonnes(inv.scope[s])} {t("t")}</dd><small>{t(SCOPE[s])}</small></div>)}</dl></section>
    <div className="wide-left"><section className="card"><h2>{t("Month by month")}</h2>{inv.lines.length ? <Stacked months={months.map((m) => ({ month: m, scopes: [of(inv, m, 1), of(inv, m, 2), of(inv, m, 3)], before: before && before.lines.length ? of(before, `${year - 1}${m.slice(4)}`) : null }))} /> : <p className="soft">{t("Nothing yet. Add a meter and two readings, or an invoice for fuel.")}</p>}</section>
      <section className="card"><h2>{t("To look at")}</h2>{alerts.length === 0 ? <p className="good"><CircleCheck aria-hidden />{t("All meters are read, and all bills agree.")}</p> : <ul className="rows">{alerts.map((a, i) => <NoticeRow key={i} notice={a} />)}</ul>}</section></div>
    <section className="card"><div className="card-top"><h2>{t("Where it comes from")}</h2><div className="actions"><a className="btn" href={`/api/export/${year}`}><FileDown />{t("Every line as a table")}</a><Link className="btn" href={`/reports/draft/${year}`}><FileText />{t("As a statement")}</Link></div></div>
      <ul className="sources">{rows.map((r) => <li key={`${r.siteId}${r.key}`}><div><b>{t(r.name)}</b><small>{r.site}</small></div><span className="track"><i className={`s${r.scope}`} style={{ width: `${(r.kg / most) * 100}%` }} /></span><span className="num"><b>{tonnes(r.kg)} {t("t")}</b><small>{n(Math.round(r.amount * 10) / 10)} {t(r.unit)}</small></span></li>)}</ul>
      <p className="soft">{guessed < 0.0005 ? t("All of it is measured or on an invoice.") : t("{n} of it is estimated, because nobody has read or written it down yet.", { n: percent(guessed) })}{inv.certificates > 0 && ` ${t("With the certificates bought, scope 2 is {n} t by the market method.", { n: tonnes(inv.market) })}`}</p></section></>;
}
