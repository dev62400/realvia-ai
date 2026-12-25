"use client";
import { useState } from "react";
import { useAct } from "@/components/client";
import { Button, Field, Notice } from "@/components/ui";
import { deleteAccount, updateAccount } from "@/server/actions/auth";
export function AccountForm({ fullName, company, email }: { fullName: string; company: string; email: string }) {
  const { pending, error, run } = useAct(), [saved, setSaved] = useState(false), [v, setV] = useState({ fullName, company, password: "" });
  const set = (k: Partial<typeof v>) => { setSaved(false); setV({ ...v, ...k }); };
  return <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); run(() => updateAccount(v), () => { setSaved(true); setV((x) => ({ ...x, password: "" })); }); }}>
    <Field label="E-mail"><input className="field" value={email} disabled /></Field><Field label="Nom"><input className="field" autoComplete="name" value={v.fullName} onChange={(e) => set({ fullName: e.target.value })} /></Field><Field label="Nom de l'espace"><input className="field" value={v.company} onChange={(e) => set({ company: e.target.value })} /></Field><Field label="Nouveau mot de passe" hint="Laissez vide pour ne pas le changer."><input className="field" type="password" autoComplete="new-password" minLength={8} value={v.password} onChange={(e) => set({ password: e.target.value })} /></Field>
    {error && <Notice tone="bad">{error}</Notice>}<Button kind="primary" type="submit" disabled={pending}>{pending ? "Enregistrement…" : saved ? "Enregistré" : "Enregistrer"}</Button></form>;
}
export function DeleteAccount() {
  const [t, setT] = useState(""), { pending, error, run } = useAct();
  return <div className="space-y-3"><p className="max-w-[60ch] text-[14.5px] text-mute">Vos personnages, produits, vidéos et fichiers sont effacés définitivement, ainsi que votre compte.</p><Field label="Écrivez SUPPRIMER pour confirmer"><input className="field max-w-xs" value={t} onChange={(e) => setT(e.target.value)} /></Field>{error && <Notice tone="bad">{error}</Notice>}<Button kind="danger" disabled={pending || t !== "SUPPRIMER"} onClick={() => run(() => deleteAccount(t))}>{pending ? "Suppression…" : "Supprimer mon compte"}</Button></div>;
}
