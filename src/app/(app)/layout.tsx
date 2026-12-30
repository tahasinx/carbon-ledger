import type { ReactNode } from "react";
import { Shell, type Place } from "@/components/shell";
import { getI18n } from "@/lib/i18n/server";
import { currentUser } from "@/lib/session";
export const dynamic = "force-dynamic";
export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await currentUser(), { t } = await getI18n();
  const places: Place[] = [{ to: "overview", label: t("Overview") }, { to: "meters", label: t("Meters") }, { to: "bills", label: t("Bills") }, { to: "entries", label: t("Other sources") }, { to: "measures", label: t("Measures") }, { to: "targets", label: t("Targets") }, { to: "products", label: t("Products") }, { to: "factors", label: t("Factors") }, { to: "reports", label: t("Statements") }, { to: "settings", label: t("Settings") }];
  return <Shell places={places} user={user.name}>{children}</Shell>;
}
