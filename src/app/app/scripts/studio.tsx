"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActButton, Chips, useAct } from "@/components/client";
import { SceneLines } from "@/components/scene-lines";
import { Button, ButtonLink, cx, date, Empty, Field, Notice } from "@/components/ui";
import { DURATIONS, LANGUAGES, STYLES, TONES, type Duration } from "@/core/catalog";
import { SCRIPT_CREDITS } from "@/core/pricing";
import type { Product, Script } from "@/core/types";
import { deleteItem, generateScripts, saveScript } from "@/server/actions/library";

export function ScriptStudio({ products, scripts, enabled, tone }: { products: Product[]; scripts: Script[]; enabled: boolean; tone: string }) {
  const router = useRouter(), gen = useAct(), save = useAct();
  const [b, setB] = useState({ productId: products[0]?.id ?? "", style: "ugc", tone, language: "fr", duration: 15 as Duration, notes: "" });
  const [cur, setCur] = useState<Script | null>(scripts[0] ?? null), [i, setI] = useState(0), [dirty, setDirty] = useState(false);
  const v = cur?.variants[i];
  if (!products.length) return <Empty title="Importez d'abord un produit" text="Les scripts s'appuient sur ses avantages vérifiables."><ButtonLink kind="primary" href="/app/produits/nouveau">Importer un produit</ButtonLink></Empty>;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,330px)_minmax(0,1fr)]">
      <div className="space-y-5">
        <Field label="Produit"><select className="field" value={b.productId} onChange={(e) => setB({ ...b, productId: e.target.value })}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Style"><select className="field" value={b.style} onChange={(e) => setB({ ...b, style: e.target.value })}>{STYLES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select></Field>
        <Chips label="Ton" value={b.tone} options={TONES} onChange={(x) => setB({ ...b, tone: x })} />
        <Chips label="Durée" value={b.duration} options={DURATIONS.map((d) => ({ id: d, label: `${d} s` }))} onChange={(x) => setB({ ...b, duration: x })} />
        <Field label="Langue"><select className="field" value={b.language} onChange={(e) => setB({ ...b, language: e.target.value })}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
        <Field label="Consignes (facultatif)"><textarea className="field min-h-20" maxLength={800} value={b.notes} onChange={(e) => setB({ ...b, notes: e.target.value })} /></Field>
        {gen.error && <Notice tone="bad">{gen.error}</Notice>}
        {!enabled && <Notice tone="warn">Le générateur nécessite une clé Google Gemini.</Notice>}
        <Button kind="primary" className="w-full" disabled={gen.pending || !enabled} onClick={() => gen.run(() => generateScripts(b), (s) => { setCur(s); setI(0); setDirty(false); router.refresh(); })}>{gen.pending ? "Écriture en cours…" : `Générer 3 variantes (${SCRIPT_CREDITS} crédits)`}</Button>
        {scripts.length > 0 && <div className="border-t border-line pt-5"><h2 className="mb-2 text-[16px]">Scripts enregistrés</h2><ul className="max-h-80 space-y-1 overflow-y-auto">{scripts.map((s) => <li key={s.id}><button type="button" aria-pressed={cur?.id === s.id} onClick={() => { setCur(s); setI(0); setDirty(false); }} className={cx("w-full rounded-lg px-3 py-2 text-left text-[14px]", cur?.id === s.id ? "bg-raised" : "text-soft hover:bg-panel")}><span className="block truncate">{s.title}</span><span className="text-[13px] text-mute">{s.brief.duration} s · {date(s.created_at)}</span></button></li>)}</ul></div>}
      </div>
      <div className="min-w-0">
        {cur && v ? <>
          <div className="mb-5 flex flex-wrap items-center gap-2" role="group" aria-label="Variantes">{cur.variants.map((_, k) => <button key={k} type="button" aria-pressed={i === k} onClick={() => setI(k)} className={cx("rounded-lg border px-3.5 py-1.5 text-[14px]", i === k ? "border-violet bg-violet/16" : "border-line-strong text-soft hover:border-mute")}>Variante {"ABCDEF"[k]}</button>)}</div>
          <dl className="mb-5 grid gap-x-8 gap-y-3 text-[14.5px] sm:grid-cols-2">{([["Angle", v.angle], ["Problème", v.problem], ["Solution", v.solution], ["Appel à l'action", v.cta]] as const).map(([k, x]) => <div key={k}><dt className="text-mute">{k}</dt><dd>{x}</dd></div>)}</dl>
          <SceneLines scenes={v.scenes} target={cur.brief.duration} onChange={(scenes) => { setDirty(true); setCur({ ...cur, variants: cur.variants.map((x, k) => (k === i ? { ...x, scenes } : x)) }); }} />
          {save.error && <Notice tone="bad" className="mt-4">{save.error}</Notice>}
          <div className="mt-6 flex flex-wrap items-start gap-2">{dirty ? <Button kind="primary" disabled={save.pending} onClick={() => save.run(() => saveScript(cur.id, cur.title, cur.variants), () => setDirty(false))}>{save.pending ? "Enregistrement…" : "Enregistrer les modifications"}</Button> : <ButtonLink kind="primary" href={`/app/creer?script=${cur.id}&variante=${i}`}>Créer la vidéo avec cette variante</ButtonLink>}{!dirty && <ButtonLink href={`/app/clips?script=${cur.id}&variante=${i}`}>Filmer ce script moi-même</ButtonLink>}<ActButton kind="quiet" confirm="Confirmer" action={async () => { const r = await deleteItem("script", cur.id); if (r.ok) setCur(null); return r; }}>Supprimer</ActButton></div>
        </> : <Empty title="Trois angles à comparer" text="Chaque génération propose trois accroches différentes, à tester l'une contre l'autre."><Link className="text-violet-soft underline" href="/app/produits">Compléter les avantages du produit</Link></Empty>}
      </div>
    </div>
  );
}
