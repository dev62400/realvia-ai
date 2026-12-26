"use client";
import { ArrowDown, ArrowUp, ArrowsClockwise, FilmStrip, Image as ImageIcon, Plus, Trash, VideoCamera } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ActButton, AutoRefresh, Chips, Drop, useAct } from "@/components/client";
import { Button, cx, Field, isWorking, media, Notice, Shot, Status } from "@/components/ui";
import { ClipSlot } from "@/components/clips";
import { VoicePicker } from "@/components/voices";
import { CAPTION_STYLES, LANGUAGES } from "@/core/catalog";
import { checkText } from "@/core/compliance";
import { animateCredits, keyframeCredits, TRANSLATE_CREDITS } from "@/core/pricing";
import type { VoiceOption } from "@/core/providers";
import type { Settings, Voice } from "@/core/schemas";
import type { Project, Scene } from "@/core/types";
import { deleteItem } from "@/server/actions/library";
import { addScene, animateProject, changeVoice, deleteScene, moveScene, regenerateScene, renderProject, translateProject, updateScene, updateSettings } from "@/server/actions/projects";

const costOf = (p: Project, s: Scene) => s.source_path ? 0 : animateCredits({ kind: s.kind, line: s.line, target_seconds: Number(s.target_seconds) }, p.brief.resolution, p.engine);

export function Editor({ project: p, scenes, voices, hasLogo, canTranslate }: { project: Project; scenes: Scene[]; voices: VoiceOption[]; hasLogo: boolean; canTranslate: boolean }) {
  const router = useRouter();
  const [tab, setTab] = useState<"scenes" | "habillage" | "voix" | "langues">("scenes");
  const [focus, setFocus] = useState(0), [adding, setAdding] = useState(false), clips = p.engine === "clips";
  const busy = isWorking(p.status) || scenes.some((s) => isWorking(s.status));
  const allReady = scenes.every((s) => s.status === "ready");
  const noImage = scenes.filter((s) => !s.keyframe_path && !s.source_path && s.status !== "keyframe_pending"), toAnimate = scenes.filter((s) => (s.keyframe_path || s.source_path) && s.status !== "ready");
  const cost = noImage.length ? noImage.length * (p.engine === "sandbox" ? 1 : keyframeCredits(p.brief.resolution)) : toAnimate.reduce((n, s) => n + costOf(p, s), 0);
  const ratio = p.brief.format.replace(":", "/"), shown = scenes[Math.min(focus, scenes.length - 1)];
  const doneCount = scenes.filter((s) => (p.status === "storyboard" ? s.status !== "keyframe_pending" : s.status === "ready")).length;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)] xl:gap-12">
      <AutoRefresh active={busy} />
      <div className="lg:sticky lg:top-8 lg:self-start">
        <div className={cx("mx-auto overflow-hidden rounded-[20px] border border-line-strong bg-black", p.brief.format === "9:16" && "max-w-[320px]")} style={{ aspectRatio: ratio }}>
          {p.output_path ? <video key={p.output_path} src={media(p.output_path)} poster={media(p.poster_path)} controls playsInline preload="metadata" className="size-full" />
            : <Shot path={shown?.keyframe_path} alt={`Image de la scène ${focus + 1}`} ratio={ratio} working={busy} className="size-full" />}
        </div>
        <div className="mt-4 space-y-3">
          <p className="flex items-center justify-between"><Status value={p.status} label={clips && p.status === "animating" ? "Préparation des images" : undefined} />{busy && p.status !== "rendering" && <span className="num text-[13px] text-mute">{doneCount} sur {scenes.length}</span>}{p.output_duration && !busy && <span className="num text-[13px] text-mute">{Number(p.output_duration).toFixed(1)} s · {p.brief.resolution === "4k" ? "4K" : p.brief.resolution} · {p.brief.format}</span>}</p>
          {p.error && <Notice tone="bad">{p.error}</Notice>}
          {p.engine === "sandbox" && <Notice tone="warn">Vidéo factice du bac à sable. Elle ne reflète pas la qualité des moteurs IA.</Notice>}
          {!busy && !allReady && <ActButton kind="primary" className="w-full" action={() => animateProject(p.id)}>{noImage.length ? `Générer ${noImage.length} image${noImage.length > 1 ? "s" : ""} (${cost} crédits)` : clips ? "Relancer la préparation (gratuit)" : `Animer ${toAnimate.length} scène${toAnimate.length > 1 ? "s" : ""} (${cost ? `${cost} crédits` : "gratuit"})`}</ActButton>}
          {!busy && allReady && (p.render_stale || !p.output_path) && <ActButton kind="primary" className="w-full" action={() => renderProject(p.id)}>Refaire le montage (gratuit)</ActButton>}
          {p.output_path && !busy && <a href={media(p.output_path, `${p.title}.mp4`)} className={cx("inline-flex h-10 w-full items-center justify-center rounded-[10px] px-4 text-[14.5px] font-medium transition", p.render_stale || !allReady ? "border border-line-strong hover:bg-raised" : "bg-fg text-ink hover:bg-white")}>Télécharger le MP4</a>}
        </div>
      </div>

      <div className="min-w-0">
        <div role="tablist" aria-label="Édition" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
          {([["scenes", "Scènes"], ["habillage", "Habillage"], ["voix", "Voix"], ["langues", "Langues"]] as const).filter(([id]) => !(clips && id === "voix" && !voices.some((v) => v.provider === "libre"))).map(([id, l]) => <button key={id} role="tab" type="button" aria-selected={tab === id} onClick={() => setTab(id)} className={cx("-mb-px border-b-2 px-3.5 py-2.5 text-[15px]", tab === id ? "border-violet text-fg" : "border-transparent text-mute hover:text-fg")}>{l}</button>)}
        </div>

        {tab === "scenes" && <>
          {p.status === "storyboard_ready" && <Notice className="mb-4">Vérifiez l&apos;emballage, les inscriptions et les mains sur chaque image. Refaites celles qui ne conviennent pas avant de lancer l&apos;animation.</Notice>}
          <ol className="space-y-3">{scenes.map((s, i) => <SceneCard key={s.id} p={p} s={s} i={i} last={i === scenes.length - 1} busy={busy} onFocus={() => setFocus(i)} />)}</ol>
          {adding && <div className="mt-4"><ClipSlot projectId={p.id} onDone={() => setAdding(false)} /></div>}
          <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {!clips && <ActButton small disabled={busy} action={() => addScene(p.id)}><Plus /> Ajouter une scène</ActButton>}
              {!adding && <Button small disabled={busy || scenes.length >= 12} onClick={() => setAdding(true)}><VideoCamera /> {clips ? "Ajouter une photo ou un clip" : "Ajouter mon clip"}</Button>}
            </div>
            <ActButton small kind="danger" disabled={busy} confirm="Confirmer la suppression" action={async () => { const r = await deleteItem("project", p.id); if (r.ok) router.push("/app/projets"); return r; }}><Trash /> Supprimer la vidéo</ActButton>
          </div>
        </>}
        {tab === "habillage" && <Dressing p={p} busy={busy} hasLogo={hasLogo} hasClips={scenes.some((s) => s.source_path)} />}
        {tab === "voix" && <VoiceTab p={p} scenes={scenes} voices={voices} busy={busy} />}
        {tab === "langues" && <Languages p={p} busy={busy} enabled={canTranslate} />}
      </div>
    </div>
  );
}

function SceneCard({ p, s, i, last, busy, onFocus }: { p: Project; s: Scene; i: number; last: boolean; busy: boolean; onFocus: () => void }) {
  const from = () => ({ kind: s.kind, line: s.line, action: s.action, shot: s.shot, trimStart: Number(s.trim_start), trimEnd: Number(s.trim_end) });
  const [d, setD] = useState(from);
  const { pending, error, run } = useAct(), [swap, setSwap] = useState(false), own = !!s.source_path, photo = /\.(jpe?g|png|webp)$/.test(s.source_path ?? "");
  useEffect(() => setD(from()), [s.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  const dirty = JSON.stringify(d) !== JSON.stringify(from()), working = isWorking(s.status), max = Math.max(0, own ? Number(s.clip_duration ?? 0) - 1 : Number(s.clip_duration ?? 0) / 2 - 0.3);
  return (
    <li className="card grid gap-4 p-4 sm:grid-cols-[128px_minmax(0,1fr)]" onFocus={onFocus}>
      <div>
        {s.clip_path && s.status === "ready" ? <video src={media(s.clip_path)} poster={media(s.keyframe_path)} muted loop playsInline preload="none" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} className="w-full rounded-lg bg-raised object-cover" style={{ aspectRatio: p.brief.format.replace(":", "/") }} />
          : <button type="button" onClick={onFocus} className="block w-full" aria-label={`Afficher la scène ${i + 1}`}><Shot path={s.keyframe_path} alt={`Scène ${i + 1}`} ratio={p.brief.format.replace(":", "/")} working={working} className="rounded-lg" /></button>}
      </div>
      <div className="min-w-0 space-y-2.5">
        <div className="flex items-center gap-3 text-[14px]"><span className="num font-semibold">Scène {i + 1}</span><Status value={s.status} label={own && s.status === "clip_pending" ? "Préparation" : undefined} />
          <span className="ml-auto flex">
            <IconAct label={`Monter la scène ${i + 1}`} disabled={busy || i === 0} action={() => moveScene(p.id, s.id, -1)}><ArrowUp size={17} /></IconAct>
            <IconAct label={`Descendre la scène ${i + 1}`} disabled={busy || last} action={() => moveScene(p.id, s.id, 1)}><ArrowDown size={17} /></IconAct>
            <IconAct label={`Supprimer la scène ${i + 1}`} disabled={busy} action={() => deleteScene(p.id, s.id)}><Trash size={17} /></IconAct>
          </span></div>
        {s.error && <Notice tone="bad">{s.error}</Notice>}
        <textarea aria-label={own ? "Texte des sous-titres" : "Réplique"} className="field min-h-16 text-[16px]" maxLength={own ? 800 : 220} disabled={busy} value={d.line} placeholder={own ? "Pas de sous-titres" : "Sans parole"} onChange={(e) => setD({ ...d, line: e.target.value })} />
        {checkText(d.line).map((x) => <p key={x.message} className={cx("text-[13.5px]", x.level === "block" ? "text-bad" : "text-warn")}>« {x.excerpt} » : {x.message}</p>)}
        <details className="text-[14px]"><summary className="w-fit text-mute hover:text-fg">{photo ? "Coupe" : own ? "Son et coupe" : "Jeu, cadrage et coupe"}</summary>
          <div className="mt-3 space-y-3">
            {photo ? null : own ? <label className="flex items-center gap-3"><input type="checkbox" className="size-4 accent-violet" disabled={busy} checked={d.kind === "talking"} onChange={(e) => setD({ ...d, kind: e.target.checked ? "talking" : "broll" })} /> Garder le son du clip</label> : <>
            <Field label="Action"><input className="field" maxLength={400} disabled={busy} value={d.action} onChange={(e) => setD({ ...d, action: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Cadrage"><input className="field" maxLength={200} disabled={busy} value={d.shot} onChange={(e) => setD({ ...d, shot: e.target.value })} /></Field>
              <Field label="Type"><select className="field" disabled={busy} value={d.kind} onChange={(e) => setD({ ...d, kind: e.target.value as Scene["kind"] })}><option value="talking">Face caméra</option><option value="broll">Plan produit</option></select></Field>
            </div></>}
            {s.clip_duration && max > 0 && <div className="grid gap-3 sm:grid-cols-2">{([["trimStart", "Couper au début"], ["trimEnd", "Couper à la fin"]] as const).map(([k, l]) => <Field key={k} label={`${l} : ${d[k].toFixed(1)} s`}><input type="range" min={0} max={max} step={0.1} disabled={busy} value={d[k]} onChange={(e) => setD({ ...d, [k]: Number(e.target.value) })} className="w-full accent-violet" /></Field>)}</div>}
          </div>
        </details>
        {error && <Notice tone="bad">{error}</Notice>}
        <div className="flex flex-wrap items-start gap-2">
          {dirty ? <><Button small kind="solid" disabled={pending || busy} onClick={() => run(() => updateScene(p.id, s.id, d))}>{pending ? "Vérification…" : "Enregistrer"}</Button><Button small kind="quiet" onClick={() => setD(from())}>Annuler</Button></> : <>
            {!own && <ActButton small disabled={busy} action={() => regenerateScene(p.id, s.id, "keyframe")}><ImageIcon /> {s.keyframe_path ? "Refaire l'image" : "Créer l'image"} ({p.engine === "sandbox" ? 1 : keyframeCredits(p.brief.resolution)})</ActButton>}
            {!own && s.keyframe_path && <ActButton small disabled={busy} action={() => regenerateScene(p.id, s.id, "animate")}>{s.clip_path ? <ArrowsClockwise /> : <FilmStrip />} {s.clip_path ? "Refaire la scène" : "Animer"} ({costOf(p, s) || "gratuit"})</ActButton>}
            {!swap && <Button small disabled={busy} onClick={() => setSwap(true)}><VideoCamera /> {photo ? "Remplacer la photo" : own ? "Remplacer le clip" : "Utiliser mon clip"}</Button>}
          </>}
        </div>
        {swap && <ClipSlot projectId={p.id} scene={s} onDone={() => setSwap(false)} />}
      </div>
    </li>
  );
}

function IconAct({ label, action, children, disabled }: { label: string; action: () => Promise<any>; children: React.ReactNode; disabled?: boolean }) {
  const { pending, error, run } = useAct();
  return <button type="button" aria-label={label} title={error ?? label} disabled={disabled || pending} onClick={() => run(action)} className={cx("grid size-8 place-items-center rounded-md hover:bg-raised hover:text-fg disabled:opacity-30", error ? "text-bad" : "text-mute")}>{children}</button>;
}

function Dressing({ p, busy, hasLogo, hasClips }: { p: Project; busy: boolean; hasLogo: boolean; hasClips: boolean }) {
  const [x, setX] = useState<Settings>(p.settings);
  const [rights, setRights] = useState(false), [music, setMusic] = useState("");
  const { pending, error, run } = useAct();
  const set = (k: Partial<Settings>) => setX((v) => ({ ...v, ...k }));
  const changed = JSON.stringify(x) !== JSON.stringify(p.settings);
  return (
    <div className="space-y-8">
      <section className="space-y-5"><h2 className="text-[18px]">Sous-titres</h2>
        <Chips label="Style" value={x.captions} options={CAPTION_STYLES} onChange={(v) => set({ captions: v })} />
        <div className="flex flex-wrap gap-8"><Chips label="Position" value={x.captionPosition} options={[{ id: "bas", label: "Bas" }, { id: "centre", label: "Centre" }, { id: "haut", label: "Haut" }]} onChange={(v) => set({ captionPosition: v })} />
          <Field label="Couleur d'accent"><input type="color" value={x.accent} onChange={(e) => set({ accent: e.target.value })} className="h-9 w-16 rounded-lg border border-line-strong bg-ink p-1" /></Field></div>
      </section>
      {hasClips && <section className="space-y-3"><h2 className="text-[18px]">Cadrage de vos clips</h2><Chips label="Quand le format du clip est différent" value={x.clipFit} options={[{ id: "remplir", label: "Remplir l'écran" }, { id: "entier", label: "Clip entier sur fond flou" }]} onChange={(v) => set({ clipFit: v })} /></section>}
      <section className="space-y-5"><h2 className="text-[18px]">Prix et offre</h2>
        <div className="grid gap-4 sm:grid-cols-3"><Field label="Prix affiché"><input className="field" maxLength={20} value={x.price} onChange={(e) => set({ price: e.target.value })} /></Field><Field label="Prix barré"><input className="field" maxLength={20} value={x.comparePrice} onChange={(e) => set({ comparePrice: e.target.value })} /></Field><Field label="Offre"><input className="field" maxLength={40} value={x.offer} onChange={(e) => set({ offer: e.target.value })} placeholder="Livraison offerte" /></Field></div>
        <p className="text-[13.5px] text-mute">Un prix barré doit correspondre au prix le plus bas pratiqué au cours des 30 derniers jours.</p>
        <Chips label="Moment d'affichage" value={x.offerTiming} options={[{ id: "fin", label: "Dernière scène" }, { id: "toujours", label: "Toute la vidéo" }]} onChange={(v) => set({ offerTiming: v })} />
      </section>
      <section className="space-y-4"><h2 className="text-[18px]">Logo et mention</h2>
        {hasLogo ? <label className="flex items-center gap-3"><input type="checkbox" className="size-4 accent-violet" checked={x.logo} onChange={(e) => set({ logo: e.target.checked })} /> Afficher le logo de la marque</label> : <p className="text-[14px] text-mute">Ajoutez votre logo dans <a className="text-violet-soft underline" href="/app/marque">Identité de marque</a> pour l&apos;afficher.</p>}
        {p.engine === "clips" && !p.ai_content ? <p className="text-[13.5px] text-mute">Vous avez déclaré que ces images sont réelles : la vidéo ne porte que la mention « Voix générée par IA », si vous utilisez une voix off.</p> : <><Chips label="Position de la mention « générée par IA »" value={x.disclosurePosition} options={[{ id: "haut-gauche", label: "Haut gauche" }, { id: "haut-droite", label: "Haut droite" }, { id: "bas-gauche", label: "Bas gauche" }]} onChange={(v) => set({ disclosurePosition: v })} />
        <p className="text-[13.5px] text-mute">Cette mention est toujours affichée : le règlement européen sur l&apos;IA impose de signaler les personnes et voix de synthèse.</p></>}
      </section>
      <section className="space-y-4"><h2 className="text-[18px]">Musique</h2>
        {x.musicPath ? <><p className="flex items-center gap-3 text-[14px]"><span>{music || "Musique ajoutée"}</span><button type="button" className="text-mute underline hover:text-fg" onClick={() => set({ musicPath: null })}>Retirer</button></p>
          <Field label={`Volume : ${Math.round(x.musicVolume * 100)} %`} hint="La musique baisse d'elle-même quand le personnage parle."><input type="range" min={0} max={1} step={0.05} value={x.musicVolume} onChange={(e) => set({ musicVolume: Number(e.target.value) })} className="w-full max-w-xs accent-violet" /></Field></> : <>
          <label className="flex items-start gap-3 text-[14px]"><input type="checkbox" className="mt-0.5 size-4 accent-violet" checked={rights} onChange={(e) => setRights(e.target.checked)} /> Je dispose des droits d&apos;utilisation publicitaire de ce morceau.</label>
          {rights && <Drop kind="audio" onDone={(f) => { if (f[0]) { setMusic(f[0].name); set({ musicPath: f[0].path }); } }}>Déposez un fichier MP3, WAV ou M4A</Drop>}</>}
      </section>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button kind="primary" disabled={pending || busy || !changed} onClick={() => run(() => updateSettings(p.id, x))}>{pending ? "Enregistrement…" : "Enregistrer et refaire le montage (gratuit)"}</Button>
    </div>
  );
}

function VoiceTab({ p, scenes, voices, busy }: { p: Project; scenes: Scene[]; voices: VoiceOption[]; busy: boolean }) {
  const [v, setV] = useState<Voice>(p.voice);
  const { pending, error, run } = useAct();
  if (p.engine === "clips") {
    const free = voices.filter((x) => x.provider === "libre"), on = p.voice.provider === "libre", readable = scenes.some((s) => s.kind === "broll" && s.line);
    return <div className="space-y-5"><p className="text-soft">Une voix gratuite lit le texte de vos photos et des clips dont le son est coupé. {on ? `Voix actuelle : ${p.voice.name}.` : "Aucune voix pour l'instant."}</p>
      {!readable && <Notice>Aucune scène à lire : ajoutez du texte à une photo, ou coupez le son d&apos;un clip dans l&apos;onglet Scènes.</Notice>}
      <VoicePicker voices={free} value={v.provider === "libre" ? v : null} onChange={setV} lang={p.brief.language} />{error && <Notice tone="bad">{error}</Notice>}
      <div className="flex flex-wrap gap-2"><Button kind="primary" disabled={busy || pending || !readable || v.provider !== "libre" || (on && v.id === p.voice.id)} onClick={() => run(() => changeVoice(p.id, v))}>{pending ? "Un instant…" : "Utiliser cette voix (gratuit)"}</Button>{on && <Button disabled={busy || pending} onClick={() => run(() => changeVoice(p.id, null))}>Retirer la voix</Button>}</div></div>;
  }
  if (p.engine === "natif") return <Notice>Cette vidéo utilise le mode Tout-en-un : la voix est produite par le moteur vidéo avec l&apos;image. Pour choisir une voix, créez la vidéo en mode Voix verrouillée.</Notice>;
  return <div className="space-y-5"><VoicePicker voices={voices.filter((x) => (p.engine === "images" ? x.provider === "libre" : (p.engine === "sandbox") === (x.provider === "sandbox")))} value={v} onChange={setV} lang={p.brief.language} /><p className="text-[14px] text-mute">Changer de voix remet les scènes parlées à animer. Vous verrez le coût avant de lancer.</p>{error && <Notice tone="bad">{error}</Notice>}<Button kind="primary" disabled={busy || pending || (v.id === p.voice.id && v.provider === p.voice.provider)} onClick={() => run(() => changeVoice(p.id, v))}>Utiliser cette voix</Button></div>;
}

function Languages({ p, busy, enabled }: { p: Project; busy: boolean; enabled: boolean }) {
  const [t, setT] = useState(""), router = useRouter();
  const { pending, error, run } = useAct();
  if (!enabled) return <Notice tone="warn">La traduction nécessite une clé Google Gemini.</Notice>;
  return <div className="max-w-lg space-y-5"><p className="text-soft">{p.engine === "clips" ? "Realvia crée une copie de la vidéo avec les textes traduits. La voix off change aussi de langue, pas le son de vos clips." : "Realvia crée une copie de la vidéo avec les répliques adaptées. Les images validées sont réutilisées, il ne reste que l'animation à lancer."}</p><Field label="Langue cible"><select className="field" value={t} onChange={(e) => setT(e.target.value)}><option value="">Choisir…</option>{LANGUAGES.filter((l) => l.id !== p.brief.language).map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Field>{error && <Notice tone="bad">{error}</Notice>}<Button kind="primary" disabled={!t || busy || pending} onClick={() => run(() => translateProject(p.id, t), (d) => router.push(`/app/projets/${d.id}`))}>{pending ? "Traduction…" : `Traduire (${TRANSLATE_CREDITS} crédits)`}</Button></div>;
}
