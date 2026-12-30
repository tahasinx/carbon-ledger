import { CalendarX2, GitFork, ReceiptText, TrendingUp } from "lucide-react";
import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";
import type { Notice } from "@/services/analysis";
const ICON = { due: CalendarX2, bill: ReceiptText, split: GitFork, odd: TrendingUp };
export async function NoticeRow({ notice: x }: { notice: Notice }) {
  const { t, percent, monthName } = await getI18n(), Icon = ICON[x.kind], share = percent(Math.abs(x.share ?? 0)), month = x.month ? monthName(`${x.month}-15`) : "";
  return <li className="notice"><Icon aria-hidden /><div><Link href={x.kind === "bill" ? "/bills" : `/meters/${x.meterId}`}><b>{x.meter}</b></Link><small>{x.kind === "due" ? (x.days ? t("{n} days without a reading", { n: x.days }) : t("Has never been read")) : x.kind === "bill" ? ((x.share ?? 0) > 0 ? t("Bill {no} asks for {share} more than the meter shows", { no: x.no ?? "", share }) : t("Bill {no} asks for {share} less than the meter shows", { no: x.no ?? "", share })) : x.kind === "split" ? t("In {month} its submeters add up to {share} more than itself", { month, share }) : t("{share} more than normal in {month}", { share, month })}</small></div></li>;
}
