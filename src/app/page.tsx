import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { LanguageButton } from "@/components/i18n";
import { Mark } from "@/components/shell";
import { ThemeButton } from "@/components/theme";
import { TryIt } from "@/components/try-it";
import { FACTORS } from "@/db/factors";
import { perUnit } from "@/lib/carbon";
import { getI18n } from "@/lib/i18n/server";
import { HOME } from "@/lib/permissions";
import { findUser } from "@/lib/session";

const SOURCE = "https://github.com/tahasinx/carbon-ledger";
export const dynamic = "force-dynamic";
export default async function Landing() {
  const [{ t, locale }, user] = await Promise.all([getI18n(), findUser()]), to = user ? HOME[user.role] : "/login";
  const each = (key: string) => { const f = FACTORS.find((x) => x.key === key)!; return perUnit({ co2: f.co2 ?? 0, ch4: f.ch4 ?? 0, n2o: f.n2o ?? 0, other: f.other ?? 0 }, "AR6"); };
  const Shot = ({ name, alt }: { name: string; alt: string }) => <>{(["light", "dark"] as const).map((mode) => <img key={mode} className={`shot in-${mode}`} src={`/shots/${name}-${locale}-${mode}.webp`} alt={alt} width={1360} height={850} loading="lazy" />)}</>;
  return <div className="land"><header className="bar"><div className="wrap top"><Link className="brand" href="/"><Mark /><span>{t("Carbon Ledger")}</span></Link><span className="who" /><LanguageButton /><ThemeButton /><Link className="btn main" href={to}>{user ? t("Open the app") : t("Sign in")}</Link></div></header>
    <main><section className="hero"><div className="wrap"><div><h1>{t("Your buyer asks for your emissions. Give a figure you can prove.")}</h1><p>{t("Carbon Ledger turns meter readings and invoices into a greenhouse gas statement, and every tonne in it leads back to a dial or a paper.")}</p><div className="actions"><Link className="btn main huge" href={to}>{user ? t("Open the app") : t("Open the demo")}<ArrowRight /></Link><a className="btn huge" href={SOURCE}>{t("Source code")}</a></div></div><TryIt each={{ grid: each("grid-bd"), gas: each("natural-gas"), diesel: each("diesel") }} /></div></section>
      <section className="wrap"><Shot name="overview" alt={t("The overview with the total of the year, its months and its sources")} /></section>
      <section className="wrap duo"><div><h2>{t("Did it really save anything?")}</h2><p>{t("A busy, hot month uses more, a quiet one less. The app learns what is normal for a meter from output and weather, and holds each measure against that.")}</p><p>{t("In the demo, returning condensate saved what was promised. The white roof paint saved nothing, and the app says so.")}</p></div><Shot name="measures" alt={t("Measures with the promised and the measured saving")} /></section>
      <section className="wrap duo flip"><div><h2>{t("What was given out stays given out")}</h2><p>{t("Statements follow the energy and climate disclosures of the European voluntary standard for smaller companies. Each is sealed together with the one before, so a figure that is changed later breaks the chain in plain sight.")}</p></div><Shot name="statement" alt={t("A sealed statement for one year")} /></section>
      <section className="wrap facts-row"><h2>{t("Small print, in large print")}</h2><dl>{([[t("Every factor has its source"), t("Publisher, year and table stand next to each number. A new edition begins on its day and leaves old years alone.")], [t("Guesses are shown as guesses"), t("Days without a reading are filled in, marked, and counted as estimated in every total.")], [t("Bills are checked"), t("Each is compared with the dial. The demo has one that asks for seven percent too much.")], [t("It finds the load at night"), t("Hourly values show what runs when nobody works. In the demo it is half of the compressed air.")]] as const).map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl></section></main>
    <footer className="wrap">{t("The factory, its people and its readings are invented.")} <a href={SOURCE}>{t("Source code")}</a></footer></div>;
}
