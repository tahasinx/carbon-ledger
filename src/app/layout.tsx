import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/anek-bangla";
import type { Viewport } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import { I18nProvider } from "@/components/i18n";
import { getI18n } from "@/lib/i18n/server";
import { themeScript } from "@/lib/theme-script";
import "./globals.css";

export async function generateMetadata() {
  const { t } = await getI18n();
  return { title: { default: t("Carbon Ledger"), template: `%s | ${t("Carbon Ledger")}` }, description: t("Energy and greenhouse gases of a factory, from the dial to a sealed statement.") };
}
export const viewport: Viewport = { themeColor: "#2c1f3d" };
export default async function Root({ children }: { children: ReactNode }) {
  const { locale } = await getI18n();
  return <html lang={locale} suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body><I18nProvider locale={locale}>{children}</I18nProvider><script dangerouslySetInnerHTML={{ __html: 'window.__APP_NAME="carbon-ledger";' }} /><Script src="/js/ping.js" strategy="lazyOnload" /><Script src="/js/thedev.js" strategy="lazyOnload" /></body></html>;
}
