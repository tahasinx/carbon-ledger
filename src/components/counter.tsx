"use client";
import { useI18n } from "./i18n";
/** The figure as the dial of a meter shows it: whole tonnes in black, the tenth in red. */
export function Counter({ tonnes, digits = 5, label, small }: { tonnes: number; digits?: number; label: string; small?: boolean }) {
  const { n, locale } = useI18n();
  const tenths = Math.round(tonnes * 10), text = String(Math.floor(tenths / 10)).padStart(digits, "0");
  const glyph = (d: string) => (locale === "bn" ? "০১২৩৪৫৬৭৮৯"[Number(d)]! : d);
  return <div className={small ? "counter small" : "counter"} role="img" aria-label={`${label}: ${n(tenths / 10)} t`}>{[...text].map((d, i) => <span key={i} className={i < text.length - String(Math.floor(tenths / 10)).length ? "zero" : ""}>{glyph(d)}</span>)}<span className="tenth">{glyph(String(tenths % 10))}</span></div>;
}
