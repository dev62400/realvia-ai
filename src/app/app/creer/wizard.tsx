"use client";
import { Check } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { CharacterForm } from "@/components/character-form";
import { AutoRefresh, Chips, useAct } from "@/components/client";
import { AdPreview } from "@/components/preview";
import { ProductForm } from "@/components/product-form";
import { BLANK, SceneLines } from "@/components/scene-lines";
import { Button, cx, Field, Notice, Shot, Status } from "@/components/ui";
import { VoicePicker } from "@/components/voices";
import { DURATIONS, ENVIRONMENTS, FORMATS, LANGUAGES, labelOf, RESOLUTIONS, SCENES_FOR, STYLES, TONES, type Duration, type Format, type Language, type Resolution } from "@/core/catalog";
import { checkText } from "@/core/compliance";
import { allowsResolution, type Plan } from "@/core/plans";
import { projectCredits, SCRIPT_CREDITS, type Engine } from "@/core/pricing";
import type { Capabilities, VoiceOption } from "@/core/providers";
import type { SceneInput, Variant, Voice } from "@/core/schemas";
import type { Character, Product } from "@/core/types";
import { generateScripts } from "@/server/actions/library";
import { createProject } from "@/server/actions/projects";

const STEPS = ["Produit", "Personnage", "Décor", "Script", "Voix", "Génération"] as const;
const ENGINES: Record<Engine, { label: string; text: string }> = {
  images: { label: "Images Nano Banana", text: "Une photo réaliste du personnage avec votre produit pour chaque scène, un mouvement lent et une voix gratuite. Le plus économique : les lèvres ne bougent pas." },
  studio: { label: "Voix verrouillée", text: "La voix du personnage est générée à part, puis le visage est animé dessus. Même voix dans toutes vos vidéos." },
  natif: { label: "Tout-en-un", text: "Le moteur vidéo produit l'image et la voix ensemble. Plus économique, mais le timbre peut varier d'une scène à l'autre." },
  clips: { label: "Mes clips", text: "Vos propres vidéos, montées sans moteur IA." },
  sandbox: { label: "Bac à sable", text: "Médias factices pour tester le parcours. Aucun moteur IA n'est appelé." },
};
/** Le mode Images n'utilise que les voix libres, sans coût. */
const voicesFor = (e: Engine, all: VoiceOption[]) => all.filter((v) => (e === "images" ? v.provider === "libre" : (e === "sandbox") === (v.provider === "sandbox")));
type State = {
  step: number; productId: string; characterId: string; style: string; tone: string; language: Language; duration: Duration; format: Format; environment: string; environmentPrompt: string;
  notes: string; variants: Variant[]; scenes: SceneInput[]; voice: Voice | null; engine: Engine; resolution: Resolution; auto: boolean; title: string;
};
const KEY = "realvia:creation";

export function Wizard({ products, characters, voices, caps, plan, credits, banned, tone, initial }: { products: Product[]; characters: Character[]; voices: VoiceOption[]; caps: Capabilities; plan: Plan; credits: number; banned: string[]; tone: string; initial: { product?: string; character?: string; scenes?: SceneInput[]; brief?: { style: string; tone: string; language: string; duration: number } } }) {
  const router = useRouter();
  const [s, setS] = useState<State>(() => ({
    step: 0, productId: initial.product ?? "", characterId: initial.character ?? "", style: initial.brief?.style ?? "ugc", tone: initial.brief?.tone ?? tone, language: (initial.brief?.language as Language) ?? "fr", duration: (initial.brief?.duration as Duration) ?? 15,
    format: "9:16", environment: "salon", environmentPrompt: "", notes: "", variants: [], scenes: initial.scenes ?? [], voice: null, engine: caps.engines[0] ?? "natif", resolution: plan.maxResolution === "720p" ? "720p" : "1080p", auto: false, title: "",
  }));
  const [adding, setAdding] = useState(false);
  const gen = useAct(), go = useAct();
  const set = (p: Partial<State>) => setS((x) => ({ ...x, ...p }));

  // Un rechargement de page ne fait pas perdre la création en cours.
  useEffect(() => {
    if (initial.product || initial.character || initial.scenes) return;
    try { const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as State | null; if (saved) setS((x) => ({ ...x, ...saved, engine: caps.engines.includes(saved.engine) ? saved.engine : x.engine, resolution: allowsResolution(plan, saved.resolution) ? saved.resolution : x.resolution })); } catch { /* brouillon illisible : on repart de zéro */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch { /* stockage indisponible */ } }, [s]);
  useEffect(() => { document.getElementById("etape")?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); }, [s.step]);

  const product = products.find((p) => p.id === s.productId), character = characters.find((c) => c.id === s.characterId);
  // La voix du personnage si le mode la permet, sinon une voix du même genre.
  const usable = voicesFor(s.engine, voices), has = (v?: Voice | null) => !!v && usable.some((x) => x.id === v.id && x.provider === v.provider);
  const same = s.engine === "images" ? usable.find((v) => v.gender === character?.attributes.gender) ?? usable[0] : undefined;
  const voice: Voice | null = has(s.voice) ? s.voice : has(character?.voice) ? character!.voice : same ? { provider: same.provider, id: same.id, name: same.name } : null;
  const scenes = s.scenes;
  const blocked = scenes.some((x) => checkText(x.line, banned).some((i) => i.level === "block"));
  const cost = useMemo(() => projectCredits(scenes.map((x) => ({ kind: x.kind, line: x.line, target_seconds: x.seconds })), s.resolution, s.engine), [scenes, s.resolution, s.engine]);
  const need = s.auto ? cost.total : cost.storyboard;

  const missing: (string | null)[] = [
    !product ? "Choisissez un produit." : product.status !== "ready" ? "Attendez la fin de l'analyse du produit." : null,
    !character ? "Choisissez un personnage." : character.status !== "ready" ? "Attendez que le personnage soit prêt." : null,
    s.environment === "personnalise" && !s.environmentPrompt.trim() ? "Décrivez votre décor." : null,
    !scenes.some((x) => x.line.trim()) ? "Générez ou écrivez un script." : blocked ? "Corrigez les passages signalés en rouge." : null,
    s.engine !== "natif" && !voice ? "Choisissez une voix." : null,
    !caps.ready ? "Aucun moteur vidéo n'est configuré." : credits < need ? `Il vous manque ${need - credits} crédits.` : null,
  ];
  const reach = missing.findIndex(Boolean);
  const open = (i: number) => reach === -1 || i <= reach;

  const write = () => gen.run(() => generateScripts({ productId: s.productId, style: s.style, tone: s.tone, language: s.language, duration: s.duration, notes: s.notes }), (r) => { set({ variants: r.variants, scenes: r.variants[0]!.scenes }); router.refresh(); });
  const launch = () => go.run(() => createProject({
    title: s.title, productId: s.productId, characterId: s.characterId, engine: s.engine, autoAnimate: s.auto, scenes, voice: voice ?? character!.voice,
    brief: { style: s.style, tone: s.tone, language: s.language, duration: s.duration, format: s.format, resolution: s.resolution, environment: s.environment, environmentPrompt: s.environmentPrompt },
  }), (r) => { sessionStorage.removeItem(KEY); router.push(`/app/projets/${r.id}`); });

  const waiting = products.some((p) => p.status === "pending") || characters.some((c) => c.status === "pending");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,1fr)_280px]">
      <AutoRefresh active={waiting} />
      <div className="min-w-0">
        <nav aria-label="Étapes de création" className="-mx-1 mb-8 flex gap-1 overflow-x-auto px-1 pb-1">
          {STEPS.map((l, i) => {
            const done = open(i) && !missing[i] && i < s.step;
            return <button key={l} type="button" disabled={!open(i)} aria-current={i === s.step ? "step" : undefined} onClick={() => { setAdding(false); set({ step: i }); }} className={cx("flex shrink-0 items-center gap-2 border-b-2 px-3 py-2 text-[14.5px] transition disabled:opacity-40", i === s.step ? "border-violet text-fg" : "border-line text-mute enabled:hover:text-fg")}><span className="num">{done ? <Check weight="bold" className="text-good" aria-label="terminée" /> : i + 1}</span>{l}</button>;
          })}
        </nav>

        <section aria-labelledby="etape">
          {s.step === 0 && <>
            <StepHead title="Quel produit voulez-vous montrer ?" action={products.length > 0 && <Button small onClick={() => setAdding(!adding)}>{adding ? "Annuler" : "Importer un autre produit"}</Button>} />
            {adding || !products.length ? <ProductForm onCreated={(id) => { set({ productId: id }); setAdding(false); router.refresh(); }} /> : (
              <Picker items={products.map((p) => ({ id: p.id, name: p.name, image: p.images[0], status: p.status, error: p.error }))} value={s.productId} ratio="1/1" onPick={(id) => set({ productId: id, variants: [] })} />
            )}
          </>}

          {s.step === 1 && <>
            <StepHead title="Qui présente le produit ?" action={characters.length > 0 && <Button small onClick={() => setAdding(!adding)}>{adding ? "Annuler" : "Créer un personnage"}</Button>} />
            {adding || !characters.length ? <CharacterForm voices={voices} onCreated={(id) => { set({ characterId: id, voice: null }); setAdding(false); router.refresh(); }} /> : (
              <Picker items={characters.map((c) => ({ id: c.id, name: `${c.name}, ${c.attributes.age} ans`, image: c.portrait_path, status: c.status, error: c.error }))} value={s.characterId} ratio="3/4" onPick={(id) => set({ characterId: id, voice: null })} />
            )}
          </>}

          {s.step === 2 && <>
            <StepHead title="Où se passe la scène ?" />
            <div className="space-y-7">
              <Chips label="Décor" value={s.environment} options={[...ENVIRONMENTS, { id: "personnalise", label: "Décor personnalisé" }]} onChange={(v) => set({ environment: v })} />
              <Field label={s.environment === "personnalise" ? "Décrivez votre décor" : "Précisions (facultatif)"} hint="Lumière, moment de la journée, objets visibles."><textarea className="field min-h-20" maxLength={400} value={s.environmentPrompt} onChange={(e) => set({ environmentPrompt: e.target.value })} placeholder="Lumière de fin d'après-midi, plante verte, murs clairs" /></Field>
              <Chips label="Style de vidéo" value={s.style} options={STYLES} onChange={(v) => set({ style: v })} />
              <Chips label="Format" value={s.format} options={FORMATS.map((f) => ({ ...f, label: `${f.label} · ${f.hint}` }))} onChange={(v) => set({ format: v })} />
            </div>
          </>}

          {s.step === 3 && <>
            <StepHead title="Que dit le personnage ?" />
            <div className="space-y-5">
              <Chips label="Ton" value={s.tone} options={TONES} onChange={(v) => set({ tone: v })} />
              <div className="flex flex-wrap gap-x-8 gap-y-5">
                <Chips label="Durée" value={s.duration} options={DURATIONS.map((d) => ({ id: d, label: `${d} s` }))} onChange={(v) => set({ duration: v })} />
                <Field label="Langue"><select className="field w-44" value={s.language} onChange={(e) => set({ language: e.target.value as Language })}>{LANGUAGES.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>
              </div>
              <Field label="Consignes (facultatif)"><input className="field" maxLength={800} value={s.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="Insister sur le format voyage, viser les étudiants…" /></Field>
              <div className="flex flex-wrap gap-2">
                <Button kind="solid" disabled={gen.pending || !(caps.text || caps.sandbox)} onClick={write}>{gen.pending ? "Écriture en cours…" : `${s.variants.length ? "Regénérer" : "Générer"} 3 variantes (${SCRIPT_CREDITS} crédits)`}</Button>
                {!scenes.length && <Button onClick={() => set({ scenes: Array.from({ length: SCENES_FOR[s.duration] }, (_, i) => ({ ...BLANK, kind: i % 2 ? "broll" as const : "talking" as const })) })}>Écrire moi-même</Button>}
              </div>
              {product && !product.claims.length && <Notice tone="warn">Aucun avantage vérifiable n&apos;est renseigné pour ce produit. Les scripts resteront descriptifs. Vous pouvez en ajouter depuis sa fiche.</Notice>}
              {gen.error && <Notice tone="bad">{gen.error}</Notice>}
              {s.variants.length > 1 && <div className="grid gap-2 md:grid-cols-3" role="group" aria-label="Variantes">{s.variants.map((v, i) => {
                const on = v.scenes[0]?.action === scenes[0]?.action && v.hook === s.variants[i]?.hook && JSON.stringify(v.scenes.map((x) => x.action)) === JSON.stringify(scenes.map((x) => x.action)) && v.scenes[0]?.line === scenes[0]?.line;
                return <button key={i} type="button" aria-pressed={on} onClick={() => set({ scenes: v.scenes })} className={cx("rounded-[12px] border p-3.5 text-left transition", on ? "border-violet bg-violet/12" : "border-line hover:border-line-strong")}><span className="block text-[13px] text-mute">Variante {"ABC"[i]} · {v.angle}</span><span className="mt-1 block font-medium">« {v.hook} »</span></button>;
              })}</div>}
              {scenes.length > 0 && <SceneLines scenes={scenes} target={s.duration} banned={banned} onChange={(x) => set({ scenes: x })} />}
            </div>
          </>}

          {s.step === 4 && <>
            <StepHead title="Avec quelle voix ?" />
            {caps.engines.length > 1 && <div className="mb-7 grid gap-2 md:grid-cols-2" role="radiogroup" aria-label="Mode de génération">{caps.engines.map((e) => (
              <button key={e} type="button" role="radio" aria-checked={s.engine === e} onClick={() => set({ engine: e })} className={cx("rounded-[12px] border p-4 text-left transition", s.engine === e ? "border-violet bg-violet/12" : "border-line hover:border-line-strong")}><span className="block font-medium">{ENGINES[e].label}</span><span className="mt-1 block text-[14px] text-mute">{ENGINES[e].text}</span></button>
            ))}</div>}
            {s.engine === "natif" ? <Notice>Dans ce mode, la voix est produite par le moteur vidéo à partir de la description du personnage. Il n&apos;y a pas de voix à choisir.</Notice>
              : <VoicePicker voices={voicesFor(s.engine, voices)} value={voice} lang={s.language} gender={character?.attributes.gender} onChange={(v) => set({ voice: v })} />}
          </>}

          {s.step === 5 && <>
            <StepHead title="Prêt à générer" />
            <div className="space-y-7">
              <Field label="Titre"><input className="field max-w-md" maxLength={160} value={s.title} onChange={(e) => set({ title: e.target.value })} placeholder={product?.name} /></Field>
              <Chips label="Résolution" value={s.resolution} options={RESOLUTIONS.map((r) => ({ id: r, label: r === "4k" ? "4K" : r, hint: allowsResolution(plan, r) ? undefined : "Non incluse dans votre offre" }))} disabled={(r) => !allowsResolution(plan, r) || (r === "4k" && s.engine === "studio")} onChange={(v) => set({ resolution: v })} />
              <label className="flex max-w-xl cursor-pointer items-start gap-3"><input type="checkbox" checked={!s.auto} onChange={(e) => set({ auto: !e.target.checked })} className="mt-1 size-4 accent-violet" /><span><span className="font-medium">Valider les images avant de les animer</span><span className="block text-[14px] text-mute">Recommandé : vous vérifiez le produit et le personnage avant de payer l&apos;étape la plus coûteuse.</span></span></label>
              <table className="num w-full max-w-md text-[15px]"><tbody>
                <tr className="border-b border-line"><td className="py-2">Images du storyboard ({scenes.length} scène{scenes.length > 1 ? "s" : ""})</td><td className="text-right">{cost.storyboard}</td></tr>
                <tr className="border-b border-line"><td className="py-2">Animation, voix et montage{!s.auto && <span className="text-mute"> (après validation)</span>}</td><td className="text-right">{cost.animation}</td></tr>
                <tr><td className="py-2 font-semibold">Total en crédits</td><td className="text-right font-semibold">{cost.total}</td></tr>
              </tbody></table>
              {go.error && <Notice tone="bad">{go.error}</Notice>}
              {!caps.ready && <Notice tone="warn">Aucun moteur vidéo n&apos;est branché. Ajoutez une clé Google Gemini pour produire une vraie vidéo : la marche à suivre est dans Paramètres.</Notice>}
            </div>
          </>}
        </section>

        <footer className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          {s.step > 0 && <Button onClick={() => { setAdding(false); set({ step: s.step - 1 }); }}>Retour</Button>}
          {s.step < 5 ? <Button kind="primary" disabled={!!missing[s.step]} onClick={() => { setAdding(false); set({ step: s.step + 1 }); }}>Continuer</Button>
            : <Button kind="primary" disabled={go.pending || reach !== -1} onClick={launch}>{go.pending ? "Vérification du script…" : s.auto ? "Générer la vidéo" : "Générer le storyboard"}</Button>}
          {missing[s.step] && !adding && <span className="text-[14px] text-mute">{missing[s.step]}</span>}
        </footer>
      </div>
      <aside className="hidden xl:block"><div className="sticky top-8"><AdPreview format={s.format} person={character?.portrait_path} product={product?.images[0]} line={scenes[0]?.line} lang={s.language} place={s.step >= 2 ? labelOf([...ENVIRONMENTS, { id: "personnalise", label: "Décor personnalisé" }], s.environment) : undefined} /></div></aside>
    </div>
  );
}

function StepHead({ title, action }: { title: string; action?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 id="etape" tabIndex={-1} className="text-[25px] outline-none">{title}</h1>{action}</div>;
}

function Picker({ items, value, ratio, onPick }: { items: { id: string; name: string; image?: string | null; status: string; error: string | null }[]; value: string; ratio: string; onPick: (id: string) => void }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((i) => (
        <li key={i.id}><button type="button" aria-pressed={value === i.id} disabled={i.status === "failed"} onClick={() => onPick(i.id)} className={cx("w-full overflow-hidden rounded-card border text-left transition disabled:opacity-60", value === i.id ? "border-violet ring-2 ring-violet/40" : "border-line hover:border-line-strong")}>
          <Shot path={i.image} alt="" ratio={ratio} working={i.status === "pending"} />
          <span className="block p-3"><span className="block truncate font-medium">{i.name}</span>{i.status !== "ready" && <Status value={i.status} />}{i.error && <span className="mt-1 block text-[13px] text-bad">{i.error}</span>}</span>
        </button></li>
      ))}
    </ul>
  );
}
