"use client";
import { Paperclip, Plus } from "lucide-react";
import { useState } from "react";
import { Dialog, Said, useAct } from "./act";
import { useI18n } from "./i18n";

type File64 = { name: string; data: string } | null;
/** The scan of the paper, read in the browser. */
export function FileField({ file, set }: { file: File64; set: (f: File64) => void }) {
  const { t } = useI18n();
  return <label className="btn"><Paperclip />{file ? file.name : t("Attach the paper")}<input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (!f) return set(null); const r = new FileReader(); r.onload = () => set({ name: f.name, data: String(r.result).split(",")[1] ?? "" }); r.readAsDataURL(f); }} /></label>;
}
export function BillDialog({ meters, currency, today }: { meters: { id: number; name: string; unit: string }[]; currency: string; today: string }) {
  const { t } = useI18n(), { run, busy, result } = useAct(), [open, setOpen] = useState(false), empty = { meterId: String(meters[0]?.id ?? ""), no: "", from: "", to: "", amount: "", cost: "" }, [f, set] = useState(empty), [file, setFile] = useState<File64>(null);
  const field = (key: "no" | "from" | "to" | "amount" | "cost", label: string, type = "text") => <label className="field"><span>{label}</span><input required type={type} max={type === "date" ? today : undefined} inputMode={key === "amount" || key === "cost" ? "decimal" : undefined} value={f[key]} onChange={(e) => set({ ...f, [key]: e.target.value })} /></label>;
  return <><button className="btn main" onClick={() => setOpen(true)}><Plus />{t("Enter a bill")}</button><Dialog open={open} title={t("Enter a bill")} onClose={() => setOpen(false)}><form className="stack" onSubmit={(e) => { e.preventDefault(); run("addBill", { ...f, meterId: Number(f.meterId), file }, (r) => { if (!r.error) { setOpen(false); set(empty); setFile(null); } }); }}>
    <label className="field"><span>{t("Meter")}</span><select value={f.meterId} onChange={(e) => set({ ...f, meterId: e.target.value })}>{meters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>{field("no", t("Number of the bill"))}<div className="pair">{field("from", t("From"), "date")}{field("to", t("Until, day of the last reading"), "date")}</div><div className="pair">{field("amount", t("Amount, in {unit}", { unit: t(meters.find((x) => x.id === Number(f.meterId))?.unit ?? "") }))}{field("cost", t("Cost, in {currency}", { currency }))}</div><FileField file={file} set={setFile} />
    <div className="actions"><button className="btn main" disabled={busy}>{t("Save")}</button><button type="button" className="btn" onClick={() => setOpen(false)}>{t("Cancel")}</button></div><Said result={result} /></form></Dialog></>;
}
export function EntryForm({ sites, factors, today }: { sites: { id: number; name: string }[]; factors: { key: string; name: string; unit: string; group: string }[]; today: string }) {
  const { t } = useI18n(), { run, busy, result } = useAct(), [f, set] = useState({ siteId: String(sites[0]?.id ?? ""), factorKey: factors[0]?.key ?? "", day: today, amount: "", note: "", estimated: false }), [file, setFile] = useState<File64>(null), unit = factors.find((x) => x.key === f.factorKey)?.unit ?? "";
  return <form className="entry-form" onSubmit={(e) => { e.preventDefault(); run("addEntry", { ...f, siteId: Number(f.siteId), file }, (r) => { if (!r.error) { set({ ...f, amount: "", note: "", estimated: false }); setFile(null); } }); }}>
    <label className="field"><span>{t("What")}</span><select value={f.factorKey} onChange={(e) => set({ ...f, factorKey: e.target.value })}>{[...new Set(factors.map((x) => x.group))].map((g) => <optgroup key={g} label={t(g)}>{factors.filter((x) => x.group === g).map((x) => <option key={x.key} value={x.key}>{t(x.name)}</option>)}</optgroup>)}</select></label>
    <label className="field"><span>{t("Amount, in {unit}", { unit: t(unit) })}</span><input required inputMode="decimal" value={f.amount} onChange={(e) => set({ ...f, amount: e.target.value })} /></label><label className="field"><span>{t("Day")}</span><input type="date" required max={today} value={f.day} onChange={(e) => set({ ...f, day: e.target.value })} /></label><label className="field"><span>{t("Site")}</span><select value={f.siteId} onChange={(e) => set({ ...f, siteId: e.target.value })}>{sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
    <label className="field grow"><span>{t("Note")}</span><input maxLength={300} value={f.note} onChange={(e) => set({ ...f, note: e.target.value })} /></label><label className="tick"><input type="checkbox" checked={f.estimated} onChange={(e) => set({ ...f, estimated: e.target.checked })} />{t("Estimated")}</label><FileField file={file} set={setFile} /><button className="btn main" disabled={busy}>{t("Save")}</button><Said result={result} /></form>;
}
export function OutputForm({ products, month }: { products: { id: number; name: string; unit: string }[]; month: string }) {
  const { t } = useI18n(), { run, busy, result } = useAct(), [f, set] = useState({ productId: String(products[0]?.id ?? ""), month, amount: "" });
  return <form className="quick" onSubmit={(e) => { e.preventDefault(); run("setOutput", { ...f, productId: Number(f.productId) }, (r) => { if (!r.error) set({ ...f, amount: "" }); }); }}><select aria-label={t("Product")} value={f.productId} onChange={(e) => set({ ...f, productId: e.target.value })}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}, {t(p.unit)}</option>)}</select><input type="month" required aria-label={t("Month")} value={f.month} onChange={(e) => set({ ...f, month: e.target.value })} /><input inputMode="decimal" required aria-label={t("How much was made")} value={f.amount} onChange={(e) => set({ ...f, amount: e.target.value })} /><button className="btn" disabled={busy}>{t("Save")}</button><Said result={result} /></form>;
}
