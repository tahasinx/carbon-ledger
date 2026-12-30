import { CircleCheck, FileText, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Head } from "@/components/ui";
import { getI18n, pageTitle } from "@/lib/i18n/server";
import { allow } from "@/lib/session";
import { yearFrom } from "@/lib/year";
import { given, verify } from "@/services/report";

export const generateMetadata = pageTitle("Statements");
export default async function Reports() {
  await allow("read");
  const { t, n, year: yr, date } = await getI18n(), [list, whole, { first, last }] = await Promise.all([given(), verify(), yearFrom(undefined)]), years = Array.from({ length: last - first + 1 }, (_, i) => last - i), broken = [...whole.values()].some((v) => !v);
  return <><Head title={t("Statements")} lead={t("What was given out stays as it was. A correction is a new version with its reason. Each is sealed together with the one before.")} />
    {list.length > 0 && (broken ? <p className="said bad"><ShieldAlert />{t("A statement has been changed after it was given out. See below which seal is broken.")}</p> : <p className="said good"><CircleCheck />{t("All seals are whole. Checked just now.")}</p>)}
    {years.map((y) => { const mine = list.filter(({ s }) => s.year === y); return <section className="card" key={y}><div className="card-top"><h2>{yr(y)}</h2><Link className="btn" href={`/reports/draft/${y}`}><FileText />{t("Figures as of today")}</Link></div>{mine.length === 0 ? <p className="soft">{t("Nothing given out yet.")}</p> : <ul className="rows">{mine.map(({ s, by }) => <li key={s.id}><div><Link href={`/reports/${s.id}`}><b>{t("Version {n}", { n: s.version })}</b></Link><small>{date(s.createdAt)}, {by}{s.reason && `. ${s.reason}`}</small></div><span className="num"><b>{n(Math.round(s.content.tonnes.total * 10) / 10)} {t("t")}</b></span>{whole.get(s.id) ? <span className="good"><CircleCheck aria-hidden />{t("Seal is whole")}</span> : <span className="bad"><ShieldAlert aria-hidden />{t("Seal is broken")}</span>}</li>)}</ul>}</section>; })}</>;
}
