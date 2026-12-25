"use client";
import { useState } from "react";
import { Chips, Drop, useAct } from "@/components/client";
import { Button, Field, media, Notice } from "@/components/ui";
import { TONES } from "@/core/catalog";
import type { BrandKit } from "@/core/types";
import { updateBrand } from "@/server/actions/library";
export function BrandForm({ b }: { b: BrandKit }) {
  const { pending, error, run } = useAct(), [saved, setSaved] = useState(false), [preview, setPreview] = useState<string | null>(null);
  const [v, setV] = useState({ name: b.name, logo: b.logo_path, primary: b.primary_color, secondary: b.secondary_color, tone: b.tone, guidelines: b.guidelines, bannedWords: b.banned_words.join(", ") });
  const set = (k: Partial<typeof v>) => { setSaved(false); setV({ ...v, ...k }); };
  const logo = preview ?? media(v.logo);
  return (
    <form className="max-w-2xl space-y-7" onSubmit={(e) => { e.preventDefault(); run(() => updateBrand(v), () => setSaved(true)); }}>
      <Field label="Nom de la marque"><input className="field max-w-sm" maxLength={80} value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div><p className="mb-1.5 text-[14px] font-medium text-soft">Logo</p>{logo && <div className="mb-3 flex items-center gap-4"><span className="grid h-20 w-36 place-items-center rounded-lg border border-line bg-[repeating-conic-gradient(#26262f_0_25%,#1b1b22_0_50%)] bg-size-[14px_14px] p-3"><img src={logo} alt="Logo actuel" className="max-h-full max-w-full" /></span><button type="button" className="text-[14px] text-mute underline hover:text-fg" onClick={() => { setPreview(null); set({ logo: null }); }}>Retirer</button></div>}<Drop kind="image" onDone={(f) => { if (f[0]) { setPreview(f[0].preview); set({ logo: f[0].path }); } }}>Déposez un PNG à fond transparent</Drop></div>
      <div className="flex gap-6"><Field label="Couleur principale" hint="Mot actif des sous-titres et bloc prix."><input type="color" value={v.primary} onChange={(e) => set({ primary: e.target.value })} className="h-10 w-20 rounded-lg border border-line-strong bg-ink p-1" /></Field></div>
      <Chips label="Ton par défaut" value={v.tone} options={TONES} onChange={(x) => set({ tone: x })} />
      <Field label="Règles de communication" hint="Prises en compte dans chaque script : vouvoiement, positionnement, sujets à éviter."><textarea className="field min-h-28" maxLength={2000} value={v.guidelines} onChange={(e) => set({ guidelines: e.target.value })} /></Field>
      <Field label="Mots interdits, séparés par des virgules" hint="Une vidéo contenant l'un de ces mots est bloquée avant génération."><input className="field" maxLength={1000} value={v.bannedWords} onChange={(e) => set({ bannedWords: e.target.value })} /></Field>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button kind="primary" type="submit" disabled={pending}>{pending ? "Enregistrement…" : saved ? "Enregistré" : "Enregistrer"}</Button>
    </form>
  );
}
