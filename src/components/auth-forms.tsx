"use client";
import Link from "next/link";
import { useActionState } from "react";
import { REPORT_CATEGORIES } from "@/core/catalog";
import { submitReport } from "@/server/actions/admin";
import { requestReset, signIn, signUp, type FormState } from "@/server/actions/auth";
import { Submit } from "./client";
import { Field, Notice } from "./ui";

const Result = ({ s }: { s: FormState }) => <>{s.error && <Notice tone="bad">{s.error}</Notice>}{s.notice && <Notice tone="good">{s.notice}</Notice>}</>;

export function SignInForm() {
  const [s, go] = useActionState(signIn, {});
  return <form action={go} className="space-y-4"><Field label="E-mail"><input className="field h-11" name="email" type="email" autoComplete="email" required /></Field><Field label="Mot de passe"><input className="field h-11" name="password" type="password" autoComplete="current-password" required /></Field><Result s={s} /><Submit className="h-11! w-full">Se connecter</Submit></form>;
}
export function SignUpForm({ invitation }: { invitation?: string }) {
  const [s, go] = useActionState(signUp, {});
  if (s.notice) return <Notice tone="good">{s.notice}</Notice>;
  return <form action={go} className="space-y-4">{invitation && <input type="hidden" name="invitation" value={invitation} />}
    <div className="grid gap-4 sm:grid-cols-2"><Field label="Nom"><input className="field h-11" name="full_name" autoComplete="name" required maxLength={120} /></Field><Field label="Marque ou société"><input className="field h-11" name="company" autoComplete="organization" maxLength={80} /></Field></div>
    <Field label="E-mail professionnel"><input className="field h-11" name="email" type="email" autoComplete="email" required /></Field><Field label="Mot de passe" hint="8 caractères minimum."><input className="field h-11" name="password" type="password" autoComplete="new-password" minLength={8} required /></Field>
    <label className="flex items-start gap-2.5 text-[14px] text-soft"><input type="checkbox" name="terms" required className="mt-1 size-4 shrink-0 accent-violet" /><span>J&apos;accepte les <Link href="/transparence" target="_blank" className="text-violet-soft hover:text-fg">règles d&apos;utilisation</Link> : pas de faux témoignage, pas d&apos;imitation de personne réelle, mention IA conservée.</span></label>
    <Result s={s} /><Submit className="h-11! w-full">Créer mon compte</Submit></form>;
}
export function ResetForm() {
  const [s, go] = useActionState(requestReset, {});
  return <form action={go} className="space-y-4"><Field label="E-mail"><input className="field h-11" name="email" type="email" autoComplete="email" required /></Field><Result s={s} /><Submit className="h-11! w-full">Envoyer le lien</Submit></form>;
}
export function ReportForm() {
  const [s, go] = useActionState(submitReport, {});
  if (s.notice) return <Notice tone="good">{s.notice}</Notice>;
  return <form action={go} className="space-y-4"><Field label="Motif"><select className="field h-11" name="category" required defaultValue="">{<option value="" disabled>Choisissez un motif</option>}{REPORT_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field><Field label="Lien ou référence de la vidéo"><input className="field h-11" name="ref" required maxLength={500} placeholder="https://" /></Field><Field label="Que se passe-t-il ?"><textarea className="field min-h-32" name="details" required minLength={10} maxLength={3000} /></Field><Field label="Votre e-mail" hint="Uniquement pour vous répondre."><input className="field h-11" name="email" type="email" autoComplete="email" required /></Field><input name="site" tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px]" /><Result s={s} /><Submit className="h-11!">Envoyer le signalement</Submit></form>;
}
