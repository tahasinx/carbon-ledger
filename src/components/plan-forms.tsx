"use client";
import { FileCheck2, KeyRound, Pencil, Plus, UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { Job } from "@/app/actions";
import { Dialog, Said, useAct } from "./act";
import { useI18n } from "./i18n";

type Field = { key: string; label: string; kind?: "text" | "decimal" | "date" | "tick" | "email" | "password" | "url"; options?: [string, string][]; optional?: boolean; half?: boolean };
type Values = Record<string, string | boolean>;
/** The dialog behind most buttons: fields from a list, sent as one piece of work. */
export function FormDialog({ job, title, button, icon, quiet, start, fields, shape, hint }: { job: Job; title: string; button: string; icon?: "edit" | "add" | "person"; quiet?: boolean; start: Values; fields: Field[]; shape?: Record<string, unknown>; hint?: string }) {
  const { t } = useI18n(), { run, busy, result } = useAct(), [open, setOpen] = useState(false), [f, set] = useState(start), Icon = icon === "edit" ? Pencil : icon === "person" ? UserPlus : Plus;
  const send = () => { const out: Record<string, unknown> = { ...shape }; for (const x of fields) { const v = f[x.key]; out[x.key] = x.key.endsWith("Id") ? Number(v) : x.kind === "date" && v === "" ? null : v; } return out; };
  const show = (x: Field): ReactNode => x.kind === "tick" ? <label key={x.key} className="tick"><input type="checkbox" checked={!!f[x.key]} onChange={(e) => set({ ...f, [x.key]: e.target.checked })} />{x.label}</label> : <label key={x.key} className={x.half ? "field half" : "field"}><span>{x.label}</span>{x.options ? <select value={String(f[x.key])} onChange={(e) => set({ ...f, [x.key]: e.target.value })}>{x.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select> : <input required={!x.optional} type={x.kind === "decimal" || !x.kind ? "text" : x.kind} inputMode={x.kind === "decimal" ? "decimal" : undefined} autoComplete={x.kind === "password" ? "new-password" : undefined} maxLength={400} value={String(f[x.key] ?? "")} onChange={(e) => set({ ...f, [x.key]: e.target.value })} />}</label>;
  return <><button className={icon === "edit" ? "btn quiet" : quiet ? "btn" : "btn main"} aria-label={icon === "edit" ? title : undefined} onClick={() => { set(start); setOpen(true); }}><Icon />{button}</button><Dialog open={open} title={title} onClose={() => setOpen(false)}><form className="fields" onSubmit={(e) => { e.preventDefault(); run(job, send(), (r) => { if (!r.error) setOpen(false); }); }}>{hint && <p className="soft">{hint}</p>}{fields.map(show)}<div className="actions"><button className="btn main" disabled={busy}>{t("Save")}</button><button type="button" className="btn" onClick={() => setOpen(false)}>{t("Cancel")}</button></div><Said result={result} /></form></Dialog></>;
}
export function GiveForm({ year, again }: { year: number; again: boolean }) {
  const { t, year: yr } = useI18n(), router = useRouter(), { run, busy, result } = useAct(), [reason, setReason] = useState("");
  return <form className="quick" onSubmit={(e) => { e.preventDefault(); run("give", { year, reason }, (r) => { if (!r.error) router.push(`/reports/${r.data}`); }); }}>{again && <input className="grow" required minLength={5} maxLength={500} aria-label={t("What has changed, and why?")} placeholder={t("What has changed, and why?")} value={reason} onChange={(e) => setReason(e.target.value)} />}<button className="btn main" disabled={busy}><FileCheck2 />{again ? t("Give out a new version for {year}", { year: yr(year) }) : t("Give out the statement for {year}", { year: yr(year) })}</button><Said result={result} /></form>;
}
export function PasswordForm() {
  const { t } = useI18n(), { run, busy, result } = useAct(), [f, set] = useState({ old: "", next: "" });
  return <section className="card"><h2>{t("Your password")}</h2><form className="stack narrow" onSubmit={(e) => { e.preventDefault(); run("changePassword", f, (r) => { if (!r.error) location.assign("/login"); }); }}><label className="field"><span>{t("Current password")}</span><input type="password" autoComplete="current-password" required value={f.old} onChange={(e) => set({ ...f, old: e.target.value })} /></label><label className="field"><span>{t("New password")}</span><input type="password" autoComplete="new-password" required minLength={10} value={f.next} onChange={(e) => set({ ...f, next: e.target.value })} /></label><button className="btn" disabled={busy}>{t("Change password")}</button><Said result={result} /></form></section>;
}
export function KeyForm() {
  const { t } = useI18n(), { run, busy, result } = useAct(), [name, setName] = useState("");
  return <form className="stack" onSubmit={(e) => { e.preventDefault(); run("createKey", name, (r) => { if (!r.error) setName(""); }); }}><div className="quick"><input className="grow" required minLength={2} maxLength={120} aria-label={t("What is it for?")} placeholder={t("What is it for?")} value={name} onChange={(e) => setName(e.target.value)} /><button className="btn" disabled={busy}><KeyRound />{t("Make key")}</button></div>{typeof result.data === "string" && !result.error && <><p>{t("Copy the key now. It is not shown again.")}</p><input readOnly aria-label={t("New key")} value={result.data} onFocus={(e) => e.target.select()} /></>}<Said result={result} /></form>;
}
