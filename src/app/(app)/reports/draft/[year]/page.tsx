import Link from "next/link";
import { notFound } from "next/navigation";
import { GiveForm } from "@/components/plan-forms";
import { PrintButton } from "@/components/print";
import { Statement } from "@/components/statement";
import { isoDate } from "@/lib/format";
import { getI18n } from "@/lib/i18n/server";
import { can } from "@/lib/permissions";
import { allow } from "@/lib/session";
import { draft, given } from "@/services/report";

export default async function Draft({ params }: { params: Promise<{ year: string }> }) {
  const user = await allow("read"), { t } = await getI18n(), { year } = await params;
  if (!/^(19|20)\d{2}$/.test(year)) notFound();
  const [c, list] = await Promise.all([draft(Number(year)), given()]), over = isoDate(new Date()) >= `${Number(year) + 1}-01-01`;
  return <><div className="actions no-print"><Link className="back" href="/reports">{t("Statements")}</Link><PrintButton /></div>{can(user, "manage") && over && c.sources.length > 0 && <section className="card no-print"><GiveForm year={Number(year)} again={list.some(({ s }) => s.year === Number(year))} /></section>}<Statement c={c} /></>;
}
