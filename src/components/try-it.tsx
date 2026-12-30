"use client";
import { useState } from "react";
import { Counter } from "./counter";
import { useI18n } from "./i18n";
/** A first estimate with the factors the app begins with. */
export function TryIt({ each }: { each: { grid: number; gas: number; diesel: number } }) {
  const { t, n } = useI18n(), [f, set] = useState({ grid: 120_000, gas: 40_000, diesel: 3_000 });
  const slide = (key: keyof typeof f, label: string, max: number, step: number, unit: string) => <label><span>{label}<b>{n(f[key])} {unit}</b></span><input type="range" min={0} max={max} step={step} value={f[key]} onChange={(e) => set({ ...f, [key]: e.target.valueAsNumber })} /></label>;
  const kg = (Object.keys(f) as (keyof typeof f)[]).reduce((s, k) => s + f[k] * each[k], 0);
  return <div className="try"><Counter tonnes={(kg * 12) / 1000} label={t("Tonnes of CO2e a year")} /><p>{t("tonnes of CO2e a year, for a factory in Bangladesh that uses each month")}</p>{slide("grid", t("Electricity"), 500_000, 5_000, "kWh")}{slide("gas", t("Natural gas"), 200_000, 2_000, "m³")}{slide("diesel", t("Diesel"), 20_000, 250, t("litres"))}</div>;
}
