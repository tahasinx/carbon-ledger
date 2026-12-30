import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/components/print";
import { Statement } from "@/components/statement";
import { getI18n } from "@/lib/i18n/server";
import { toId } from "@/lib/params";
import { allow } from "@/lib/session";
import { statement, verify, versionBefore } from "@/services/report";

export default async function Report({ params }: { params: Promise<{ id: string }> }) {
  await allow("read");
  const { t, n } = await getI18n(), row = await statement(toId((await params).id));
  if (!row) notFound();
  const { s, by } = row, [whole, old] = await Promise.all([verify(), versionBefore(s)]);
  const changed = old ? s.content.sources.flatMap((x) => { const was = old.content.sources.find((y) => y.site === x.site && y.name === x.name); return !was || was.tonnes !== x.tonnes ? [{ name: `${t(x.name)}, ${x.site}`, was: was?.tonnes ?? 0, is: x.tonnes }] : []; }).concat(old.content.sources.filter((y) => !s.content.sources.some((x) => y.site === x.site && y.name === x.name)).map((y) => ({ name: `${t(y.name)}, ${y.site}`, was: y.tonnes, is: 0 }))) : [];
  return <><div className="actions no-print"><Link className="back" href="/reports">{t("Statements")}</Link><PrintButton /></div>{!whole.get(s.id) && <p className="said bad">{t("This statement, or one before it, has been changed after it was given out.")}</p>}
    {changed.length > 0 && <section className="card no-print"><h2>{t("What changed since version {n}", { n: old!.version })}</h2><ul className="rows">{changed.map((c) => <li key={c.name}><div>{c.name}</div><span className="num">{n(Math.round(c.was * 10) / 10)} {t("t")} → <b>{n(Math.round(c.is * 10) / 10)} {t("t")}</b></span></li>)}</ul></section>}
    <Statement c={s.content} seal={{ version: s.version, by, at: s.createdAt.toISOString(), hash: s.hash, reason: s.reason }} /></>;
}
