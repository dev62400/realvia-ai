"use client";
import { ArrowDown, ArrowUp, Trash } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Chips, Drop, useAct, type Uploaded } from "@/components/client";
import { complete, NO_RIGHTS, RightsForm } from "@/components/clips";
import { Button, cx, Field, Notice } from "@/components/ui";
import { FORMATS, LANGUAGES, RESOLUTIONS, type Format, type Resolution } from "@/core/catalog";
import { checkText } from "@/core/compliance";
import { allowsResolution, planOf } from "@/core/plans";
import { createFromClips, type ClipRights } from "@/server/actions/projects";

type Clip = Uploaded & { line: string; sound: boolean };

export function ClipStudio({ products, plan: planId, banned, script, initial }: { products: { id: string; name: string }[]; plan: string; banned: string[]; script: { line: string; action: string }[]; initial: { product: string; language: string } }) {
  const router = useRouter(), plan = planOf(planId), go = useAct();
  const [clips, setClips] = useState<Clip[]>([]), [d, setD] = useState<ClipRights>(NO_RIGHTS);
  const [o, setO] = useState({ title: "", productId: initial.product, language: initial.language, format: "9:16" as Format, resolution: (plan.maxResolution === "720p" ? "720p" : "1080p") as Resolution });
  const edit = (i: number, p: Partial<Clip>) => setClips((cs) => cs.map((c, k) => (k === i ? { ...c, ...p } : c)));
  const move = (i: number, dir: 1 | -1) => setClips((cs) => { const n = [...cs]; [n[i], n[i + dir]] = [n[i + dir]!, n[i]!]; return n; });
  // Les répliques du script se rangent dans l'ordre des clips déposés.
  const add = (f: Uploaded[]) => setClips((cs) => [...cs, ...f.map((x, k) => ({ ...x, line: script[cs.length + k]?.line ?? "", sound: true }))].slice(0, 12));
  const blocked = clips.some((c) => checkText(c.line, banned).some((x) => x.level === "block"));
  const missing = !clips.length ? "Ajoutez au moins un clip." : blocked ? "Corrigez les textes signalés." : !complete(d) ? "Complétez la déclaration ci-dessus." : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)] xl:gap-14">
      <div className="min-w-0 space-y-6">
        {script.length > 0 && <section className="card p-5"><h2 className="text-[17px]">Votre script à filmer</h2><p className="mt-1 text-[14px] text-mute">Un clip par réplique, déposé dans cet ordre : le texte se place tout seul.</p>
          <ol className="mt-4 space-y-3">{script.map((x, i) => <li key={i} className={cx("grid grid-cols-[24px_minmax(0,1fr)]", clips[i] && "opacity-50")}><span className="num text-mute">{i + 1}</span><div><p className="text-[17px]">{x.line || "Sans parole"}</p>{x.action && <p className="text-[14px] text-mute">{x.action}</p>}</div></li>)}</ol></section>}
        {clips.length > 0 && <ol className="space-y-3">{clips.map((c, i) => (
          <li key={c.path} className="card grid grid-cols-[84px_minmax(0,1fr)] gap-4 p-4 sm:grid-cols-[112px_minmax(0,1fr)]">
            <video src={c.preview} controls={false} muted playsInline preload="metadata" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} className="w-full rounded-lg bg-raised object-cover" style={{ aspectRatio: o.format.replace(":", "/") }} />
            <div className="min-w-0 space-y-2.5">
              <div className="flex items-center gap-2 text-[14px]"><span className="num shrink-0 font-semibold">Clip {i + 1}</span><span className="truncate text-mute">{c.name}</span>
                <span className="ml-auto flex shrink-0">{([["Monter", ArrowUp, i === 0, () => move(i, -1)], ["Descendre", ArrowDown, i === clips.length - 1, () => move(i, 1)], ["Retirer", Trash, false, () => setClips((cs) => cs.filter((_, k) => k !== i))]] as const).map(([l, I, off, fn]) => <button key={l} type="button" aria-label={`${l} le clip ${i + 1}`} disabled={off} onClick={fn} className="grid size-8 place-items-center rounded-md text-mute hover:bg-raised hover:text-fg disabled:opacity-30"><I size={17} /></button>)}</span></div>
              <Field label="Texte des sous-titres"><textarea className="field min-h-16 text-[16px]" maxLength={800} value={c.line} placeholder="Écrivez ce qui est dit dans le clip. Vide : pas de sous-titres." onChange={(e) => edit(i, { line: e.target.value })} /></Field>
              {checkText(c.line, banned).map((x) => <p key={x.message} className={cx("text-[13.5px]", x.level === "block" ? "text-bad" : "text-warn")}>« {x.excerpt} » : {x.message}</p>)}
              <label className="flex items-center gap-3 text-[14px]"><input type="checkbox" className="size-4 accent-violet" checked={c.sound} onChange={(e) => edit(i, { sound: e.target.checked })} /> Garder le son du clip</label>
            </div>
          </li>))}</ol>}
        {clips.length < 12 && <Drop kind="video" multiple onDone={add}>{clips.length ? "Ajouter d'autres clips" : "Déposez vos clips ici, ou touchez pour les choisir"}<span className="mt-1 block text-[13px]">MP4, MOV ou WebM · 60 secondes et 150 Mo par clip · 6 à la fois</span></Drop>}
        {clips.length > 0 && <section className="border-t border-line pt-6"><RightsForm value={d} onChange={setD} /></section>}
      </div>
      <div className="space-y-5 lg:sticky lg:top-8 lg:self-start">
        <Field label="Titre (facultatif)"><input className="field" maxLength={160} value={o.title} onChange={(e) => setO({ ...o, title: e.target.value })} /></Field>
        <Field label="Produit (facultatif)" hint="Son prix sera affiché à la fin de la vidéo."><select className="field" value={o.productId} onChange={(e) => setO({ ...o, productId: e.target.value })}><option value="">Aucun</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Chips label="Format" value={o.format} options={FORMATS} onChange={(format) => setO({ ...o, format })} />
        <Chips label="Résolution" value={o.resolution} options={RESOLUTIONS.map((r) => ({ id: r, label: r === "4k" ? "4K" : r }))} disabled={(r) => !allowsResolution(plan, r)} onChange={(resolution) => setO({ ...o, resolution })} />
        <Field label="Langue des sous-titres"><select className="field" value={o.language} onChange={(e) => setO({ ...o, language: e.target.value })}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
        {plan.watermark && <p className="text-[13.5px] text-mute">L&apos;offre {plan.name} ajoute un filigrane.</p>}
        {go.error && <Notice tone="bad">{go.error}</Notice>}
        <Button kind="primary" className="w-full" disabled={!!missing || go.pending} onClick={() => go.run(() => createFromClips({ ...o, clips: clips.map(({ path, line, sound }) => ({ path, line, sound })), declaration: d }), (r) => router.push(`/app/projets/${r.id}`))}>{go.pending ? "Un instant…" : "Monter ma vidéo (gratuit)"}</Button>
        {missing && clips.length > 0 && <p className="text-[13.5px] text-mute">{missing}</p>}
      </div>
    </div>
  );
}
