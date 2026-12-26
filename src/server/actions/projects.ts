"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { FORMATS, language, LANGUAGES, RESOLUTIONS, STYLES, TONES, ENVIRONMENTS } from "@/core/catalog";
import { checkText } from "@/core/compliance";
import { admin, done, moveCredits, ok } from "@/core/db";
import { isImage } from "@/core/media/files";
import { LAUNCH_ERRORS, launch, loadProject, render } from "@/core/pipeline";
import { allowsResolution } from "@/core/plans";
import { TRANSLATE_CREDITS } from "@/core/pricing";
import { capabilities, listVoices } from "@/core/providers";
import { briefSchema, sceneInputSchema, settingsSchema, voiceSchema, type Brief, type SceneInput, type Settings, type Voice } from "@/core/schemas";
import { review, translateLines } from "@/core/services";
import { formatPrice } from "@/core/shopify";
import type { BrandKit, Character, Product, Project, Scene } from "@/core/types";
import { act, UserError } from "../action";
import { own, planFor, type Session } from "../session";

const refresh = () => revalidatePath("/app", "layout");
const BUSY = ["storyboard", "animating", "rendering"];

async function open(s: Session, id: string, o: { idle?: boolean } = {}) {
  await own<Project>("projects", id, s.workspace.id);
  const p = await loadProject(id);
  if (o.idle && BUSY.includes(p.project.status)) throw new UserError("Une génération est en cours. Attendez qu'elle se termine.");
  return p;
}
const brandOf = async (ws: string) => (await admin().from("brand_kits").select("*").eq("workspace_id", ws).maybeSingle()).data as BrandKit | null;

function requireEngine(engine: string) {
  const caps = capabilities();
  if (!caps.engines.includes(engine as never)) throw new UserError(caps.ready ? "Ce moteur n'est pas configuré." : "Aucun moteur vidéo n'est configuré. Voir Paramètres.");
}

/** Refuse avant de dépenser : témoignages inventés, célébrités, allégations de santé… */
async function guard(s: Session, o: { scenes: Pick<Scene, "line" | "action" | "shot">[]; environment: string; product: Product | null; character: string }) {
  const brand = await brandOf(s.workspace.id);
  const issues = await review({ workspaceId: s.workspace.id }, {
    lines: o.scenes.map((x) => x.line), directions: [...o.scenes.flatMap((x) => [x.action, x.shot]), o.environment].filter(Boolean),
    facts: o.product?.claims ?? [], bannedWords: brand?.banned_words, character: o.character,
  });
  const bad = issues.filter((i) => i.level === "block");
  if (bad.length) throw new UserError(bad.map((b) => `${b.message} Passage concerné : « ${b.excerpt} ».`).join(" "));
}

export async function createProject(input: { title: string; productId: string; characterId: string; brief: Brief; voice: Voice; engine: string; autoAnimate: boolean; scenes: SceneInput[] }) {
  return act(async (s) => {
    const brief = briefSchema.parse(input.brief), voice = voiceSchema.parse(input.voice);
    const scenes = z.array(sceneInputSchema).min(1, "Ajoutez au moins une scène.").max(12).parse(input.scenes);
    const plan = planFor(s);
    if (!STYLES.some((x) => x.id === brief.style) || !TONES.some((x) => x.id === brief.tone)) throw new UserError("Style ou ton inconnu.");
    if (brief.environment === "personnalise" ? !brief.environmentPrompt : !ENVIRONMENTS.some((e) => e.id === brief.environment)) throw new UserError("Décrivez votre décor.");
    if (!allowsResolution(plan, brief.resolution)) throw new UserError(`La résolution ${brief.resolution} n'est pas disponible sur votre compte.`);
    if (!scenes.some((x) => x.line)) throw new UserError("Écrivez au moins une réplique.");
    requireEngine(input.engine);
    const engine = input.engine as Project["engine"];
    if (brief.resolution === "4k" && engine === "studio" && scenes.some((x) => x.kind === "talking")) throw new UserError("Le mode Voix verrouillée ne produit pas de 4K native sur les scènes parlées. Choisissez 1080p ou le mode Tout-en-un.");
    const product = await own<Product>("products", input.productId, s.workspace.id);
    const character = await own<Character>("characters", input.characterId, s.workspace.id);
    if (!character.identity_prompt) throw new UserError("Ce personnage vient d'une image importée. Utilisez-le dans « Monter mes clips ».");
    if (product.status !== "ready") throw new UserError("L'analyse du produit n'est pas terminée.");
    if (character.status !== "ready") throw new UserError("Le personnage n'est pas encore prêt.");
    if (character.sandbox && engine !== "sandbox") throw new UserError("Ce personnage est factice. Créez-en un nouveau avec un vrai moteur d'image.");
    if (engine === "images" && voice.provider !== "libre") throw new UserError("Choisissez une des voix gratuites pour ce mode.");
    if (engine !== "natif" && !(await listVoices()).some((v) => v.provider === voice.provider && v.id === voice.id)) throw new UserError("Choisissez une voix disponible.");
    await guard(s, { scenes, environment: brief.environmentPrompt, product, character: character.attributes.details });

    const brand = await brandOf(s.workspace.id);
    const locale = language(brief.language).bcp47;
    const settings = settingsSchema.parse({ accent: brand?.primary_color, price: formatPrice(product.price, product.currency, locale), comparePrice: formatPrice(product.compare_at_price, product.currency, locale) });
    const project = ok(await admin().from("projects").insert({
      workspace_id: s.workspace.id, title: z.string().trim().max(160).parse(input.title) || product.name, product_id: product.id, character_id: character.id,
      brief, settings, voice, engine, auto_animate: !!input.autoAnimate,
    }).select("*").single()) as Project;
    const rows = ok(await admin().from("scenes").insert(scenes.map((x, i) => ({ project_id: project.id, workspace_id: s.workspace.id, position: i, kind: x.kind, line: x.line, action: x.action, shot: x.shot, target_seconds: x.seconds }))).select("*")) as Scene[];
    const error = await launch(project, rows, "keyframe");
    if (error) { await admin().from("projects").delete().eq("id", project.id); throw new UserError(error); }
    refresh();
    return { id: project.id };
  });
}

/** Anime toutes les scènes dont l'image est prête. */
export async function animateProject(id: string) {
  return act(async (s) => {
    const { project, scenes } = await open(s, id, { idle: true });
    const missing = scenes.filter((x) => !x.keyframe_path && !x.source_path);
    if (scenes.some((x) => !x.source_path && x.status !== "ready")) requireEngine(project.engine);
    const next = missing.length ? missing : scenes.filter((x) => x.status !== "ready");
    const error = next.length ? await launch(project, next, missing.length ? "keyframe" : "animate") : await render(project);
    if (error) throw new UserError(error);
    refresh();
  });
}

export async function regenerateScene(projectId: string, sceneId: string, step: "keyframe" | "animate") {
  return act(async (s) => {
    const { project, scenes } = await open(s, projectId);
    const scene = scenes.find((x) => x.id === sceneId);
    if (!scene) throw new UserError("Scène introuvable.");
    if (["keyframe_pending", "clip_pending"].includes(scene.status) || project.status === "rendering") throw new UserError("Cette scène est déjà en cours de génération.");
    if (step === "animate" && !scene.keyframe_path) throw new UserError("Générez d'abord l'image de cette scène.");
    if (scene.source_path) throw new UserError("Cette scène utilise votre clip : remplacez-le plutôt que de la régénérer.");
    requireEngine(project.engine);
    // Refaire l'image ne doit pas déclencher l'animation sans accord.
    if (project.auto_animate) done(await admin().from("projects").update({ auto_animate: false }).eq("id", projectId));
    const error = await launch(project, [scene], step);
    if (error) throw new UserError(error);
    refresh();
  });
}

const LINE_MAX = { ai: 220, clip: 800 };
const edit = z.object({ kind: z.enum(["talking", "broll"]), line: z.string().trim().max(LINE_MAX.clip, "Texte trop long."), action: z.string().trim().max(400), shot: z.string().trim().max(200), trimStart: z.coerce.number().min(0), trimEnd: z.coerce.number().min(0) });
export async function updateScene(projectId: string, sceneId: string, input: z.input<typeof edit>) {
  return act(async (s) => {
    const { project, scenes } = await open(s, projectId, { idle: true });
    const scene = scenes.find((x) => x.id === sceneId);
    if (!scene) throw new UserError("Scène introuvable.");
    const v = edit.parse(input);
    if (!scene.source_path && v.line.length > LINE_MAX.ai) throw new UserError(`Réplique limitée à ${LINE_MAX.ai} caractères.`);
    const text = v.line !== scene.line, visual = v.action !== scene.action || v.shot !== scene.shot || v.kind !== scene.kind;
    if (text || visual) {
      const product = project.product_id ? await own<Product>("products", project.product_id, s.workspace.id) : null;
      await guard(s, { scenes: [v], environment: "", product, character: "" });
    }
    if (scene.clip_duration && v.trimStart + v.trimEnd > Number(scene.clip_duration) - 0.5) throw new UserError("La coupe ne laisse pas assez d'image.");
    const trimmed = v.trimStart !== Number(scene.trim_start) || v.trimEnd !== Number(scene.trim_end);
    // Texte ou jeu modifiés : le clip existant ne correspond plus, la scène repasse à animer.
    const status = (text || visual) && scene.status === "ready" ? "keyframe_ready" : scene.status;
    done(await admin().from("scenes").update({ kind: v.kind, line: v.line, action: v.action, shot: v.shot, trim_start: v.trimStart, trim_end: v.trimEnd, status, updated_at: new Date().toISOString() }).eq("id", sceneId));
    if (status !== scene.status) done(await admin().from("projects").update({ status: "storyboard_ready" }).eq("id", projectId));
    if (trimmed) done(await admin().from("projects").update({ render_stale: true }).eq("id", projectId));
    // Clip importé : recaler les sous-titres est gratuit, donc immédiat.
    if (scene.source_path && (text || visual)) { const e = await launch(project, [{ ...scene, ...v }], "animate"); if (e) throw new UserError(e); }
    refresh();
    return { visual };
  });
}

export async function moveScene(projectId: string, sceneId: string, dir: -1 | 1) {
  return act(async (s) => {
    const { scenes } = await open(s, projectId, { idle: true });
    const i = scenes.findIndex((x) => x.id === sceneId), a = scenes[i], b = scenes[i + (dir === 1 ? 1 : -1)];
    if (!a || !b) return;
    done(await admin().from("scenes").update({ position: b.position }).eq("id", a.id));
    done(await admin().from("scenes").update({ position: a.position }).eq("id", b.id));
    done(await admin().from("projects").update({ render_stale: true }).eq("id", projectId));
    refresh();
  });
}

export async function addScene(projectId: string) {
  return act(async (s) => {
    const { project, scenes } = await open(s, projectId, { idle: true });
    if (project.engine === "clips") throw new UserError("Ajoutez un clip à cette vidéo.");
    if (scenes.length >= 12) throw new UserError("Douze scènes au maximum.");
    done(await admin().from("scenes").insert({ project_id: projectId, workspace_id: s.workspace.id, position: Math.max(-1, ...scenes.map((x) => x.position)) + 1, kind: "broll", line: "", action: "Gros plan sur le produit tenu en main", shot: "Gros plan", target_seconds: 4 }));
    done(await admin().from("projects").update({ status: "draft" }).eq("id", projectId));
    refresh();
  });
}

export async function deleteScene(projectId: string, sceneId: string) {
  return act(async (s) => {
    const { scenes } = await open(s, projectId, { idle: true });
    if (scenes.length < 2) throw new UserError("Une vidéo garde au moins une scène.");
    done(await admin().from("scenes").delete().eq("id", sceneId).eq("project_id", projectId));
    const next = ok(await admin().rpc("sync_project", { p_project: projectId }));
    if (next === "complete") done(await admin().from("projects").update({ status: "ready", render_stale: true }).eq("id", projectId));
    refresh();
  });
}

export async function updateSettings(projectId: string, input: Settings) {
  return act(async (s) => {
    const { project, scenes } = await open(s, projectId, { idle: true });
    const settings = settingsSchema.parse(input);
    if (settings.musicPath && (!settings.musicPath.startsWith(`${s.workspace.id}/uploads/`) || settings.musicPath.includes(".."))) throw new UserError("Fichier inconnu.");
    const bad = checkText(settings.offer).find((i) => i.level === "block");
    if (bad) throw new UserError(bad.message);
    done(await admin().from("projects").update({ settings, render_stale: !!project.output_path }).eq("id", projectId));
    if (scenes.every((x) => x.status === "ready")) { const e = await render(project); if (e) throw new UserError(e); }
    refresh();
  });
}

export async function renderProject(projectId: string) {
  return act(async (s) => {
    const { project, scenes } = await open(s, projectId, { idle: true });
    if (!scenes.every((x) => x.status === "ready")) throw new UserError("Animez d'abord toutes les scènes.");
    const e = await render(project);
    if (e) throw new UserError(e);
    refresh();
  });
}

/** Changer de voix impose de réanimer les scènes parlées : l'utilisateur lance l'animation quand il est prêt. */
export async function changeVoice(projectId: string, input: Voice | null) {
  return act(async (s) => {
    const { project, scenes } = await open(s, projectId, { idle: true });
    if (project.engine === "clips") {
      const voice = await freeVoice(input);
      done(await admin().from("projects").update({ voice }).eq("id", projectId));
      const said = scenes.filter((x) => x.kind === "broll" && x.line);
      const e = said.length ? await launch({ ...project, voice }, said, "animate") : null;
      if (e) throw new UserError(e);
      return refresh();
    }
    if (project.engine === "natif") throw new UserError("En mode Tout-en-un, la voix est produite par le moteur vidéo.");
    const v = voiceSchema.parse(input);
    if (!(await listVoices()).some((x) => x.provider === v.provider && x.id === v.id)) throw new UserError("Cette voix n'est pas disponible.");
    if (project.engine === "images" && v.provider !== "libre") throw new UserError("Choisissez une des voix gratuites pour ce mode.");
    done(await admin().from("projects").update({ voice: v }).eq("id", projectId));
    done(await admin().from("scenes").update({ status: "keyframe_ready" }).eq("project_id", projectId).eq("status", "ready").neq("line", "").is("source_path", null));
    ok(await admin().rpc("sync_project", { p_project: projectId }));
    refresh();
  });
}

/** Copie du projet dans une autre langue. Les images validées sont réutilisées : seule l'animation reste à payer. */
export async function translateProject(projectId: string, target: string) {
  return act(async (s) => {
    const { project, scenes } = await open(s, projectId);
    const lang = language(target);
    if (lang.id !== target || target === project.brief.language) throw new UserError("Choisissez une autre langue.");
    if (scenes.some((x) => !x.keyframe_path || (x.source_path && !x.clip_path))) throw new UserError("Terminez d'abord les images de cette vidéo.");
    const ref = crypto.randomUUID();
    if (!(await moveCredits(s.workspace.id, -TRANSLATE_CREDITS, `Traduction · ${project.title}`, `tr:${ref}`))) throw new UserError(LAUNCH_ERRORS.insufficient_credits);
    let t: Awaited<ReturnType<typeof translateLines>>;
    try { t = await translateLines({ workspaceId: s.workspace.id, projectId }, target, scenes.map((x) => x.line), project.settings.offer); }
    catch (e) { await moveCredits(s.workspace.id, TRANSLATE_CREDITS, "Remboursement : traduction échouée", `tr-refund:${ref}`); throw e; }
    const copy = ok(await admin().from("projects").insert({
      workspace_id: s.workspace.id, title: `${project.title} (${lang.label})`.slice(0, 160), product_id: project.product_id, character_id: project.character_id,
      brief: { ...project.brief, language: target }, settings: { ...project.settings, offer: t.offer }, voice: project.voice, engine: project.engine, ai_content: project.ai_content, auto_animate: false, status: "storyboard_ready",
    }).select("*").single()) as Project;
    // Copie physique : supprimer l'original ne doit pas casser la traduction.
    const rows = await Promise.all(scenes.map(async (x, i) => {
      const id = crypto.randomUUID(), to = `${s.workspace.id}/projects/${copy.id}/${id}-image.jpg`;
      const { error } = await admin().storage.from("media").copy(x.keyframe_path!, to);
      if (error) throw new Error(error.message);
      let clip: Partial<Scene> = {};
      if (x.source_path) {
        // Clip importé : l'image et le son restent, seuls les sous-titres changent de langue.
        const clip_path = `${s.workspace.id}/projects/${copy.id}/${id}${x.clip_path!.slice(x.clip_path!.lastIndexOf("-source-"))}`;
        const r = await admin().storage.from("media").copy(x.clip_path!, clip_path);
        if (r.error) throw new Error(r.error.message);
        clip = { source_path: x.source_path, clip_path, clip_duration: x.clip_duration, trim_start: x.trim_start, trim_end: x.trim_end };
      }
      return { id, project_id: copy.id, workspace_id: s.workspace.id, position: i, kind: x.kind, line: t.lines[i]!, action: x.action, shot: x.shot, target_seconds: x.target_seconds, keyframe_path: to, status: "keyframe_ready", source_path: null, clip_path: null, clip_duration: null, trim_start: 0, trim_end: 0, ...clip };
    }));
    const inserted = ok(await admin().from("scenes").insert(rows).select("*")) as Scene[];
    if (project.engine === "clips") { const e = await launch(copy, inserted, "animate"); if (e) throw new UserError(e); }
    refresh();
    return { id: copy.id };
  });
}

// Clips importés : aucun moteur IA, aucun crédit --------------------------------------------------------
const clipSchema = z.object({ path: z.string().max(200), line: z.string().trim().max(LINE_MAX.clip, "Texte trop long."), sound: z.boolean() });
export type ClipInput = z.infer<typeof clipSchema>;
export type ClipRights = { rights: boolean; origin: "" | "reel" | "ia" };

function declared(d: ClipRights): boolean {
  if (d.rights !== true) throw new UserError("Confirmez que vous avez les droits sur ces clips et l'accord des personnes visibles.");
  if (d.origin !== "reel" && d.origin !== "ia") throw new UserError("Indiquez si ces images sont réelles ou créées avec une IA.");
  return d.origin === "ia";
}
const sourceOf = (s: Session, path: string) => {
  const rest = path.startsWith(`${s.workspace.id}/`) ? path.slice(s.workspace.id.length + 1) : "";
  // Un fichier importé, ou une image déjà rangée dans un produit ou un personnage de cet espace.
  if (!/^uploads\/[\w-]+\.(mp4|mov|webm|jpg|png|webp)$/.test(rest) && !/^products\/[0-9a-f-]{36}\/ref-\d+\.jpg$/.test(rest) && !/^characters\/[0-9a-f-]{36}\/portrait\.jpg$/.test(rest)) throw new UserError("Fichier inconnu.");
  return path;
};
const clipRow = (s: Session, project: string, position: number, c: ClipInput) => ({
  project_id: project, workspace_id: s.workspace.id, position, kind: c.sound && !isImage(c.path) ? "talking" : "broll", line: c.line, action: "", shot: "", target_seconds: 5,
  source_path: sourceOf(s, c.path), source_attested_at: new Date().toISOString(),
});

/** La présence d'un personnage créé par IA suffit à imposer la mention, même si l'utilisateur déclare des images réelles. */
async function showsAiCharacter(s: Session, clips: ClipInput[]): Promise<boolean> {
  const ids = [...new Set(clips.flatMap((c) => /\/characters\/([0-9a-f-]{36})\//.exec(c.path)?.[1] ?? []))];
  if (!ids.length) return false;
  const rows = ok(await admin().from("characters").select("attributes").eq("workspace_id", s.workspace.id).in("id", ids)) as Pick<Character, "attributes">[];
  return rows.length < ids.length || rows.some((c) => c.attributes.origin !== "reel");
}

const NO_VOICE: Voice = { provider: "sandbox", id: "clips", name: "Sans voix off" };
async function freeVoice(v: Voice | null): Promise<Voice> {
  if (!v) return NO_VOICE;
  const known = (await listVoices()).find((x) => x.provider === "libre" && x.provider === v.provider && x.id === v.id);
  if (!known) throw new UserError("Cette voix n'est pas disponible. Choisissez-en une autre.");
  return { provider: known.provider, id: known.id, name: known.name };
}

export async function createFromClips(input: { title: string; productId: string; language: string; format: string; resolution: string; voice: Voice | null; clips: ClipInput[]; declaration: ClipRights }) {
  return act(async (s) => {
    const plan = planFor(s), stated = declared(input.declaration);
    const clips = z.array(clipSchema).min(1, "Ajoutez au moins un clip.").max(12, "Douze clips au maximum.").parse(input.clips);
    const videos = clips.filter((c) => !isImage(c.path)).map((c) => c.path);
    if (new Set(videos).size !== videos.length) throw new UserError("Le même clip est ajouté deux fois.");
    const ai = (await showsAiCharacter(s, clips)) || stated;
    if (!LANGUAGES.some((l) => l.id === input.language) || !FORMATS.some((f) => f.id === input.format) || !RESOLUTIONS.some((r) => r === input.resolution)) throw new UserError("Réglage inconnu.");
    const voice = await freeVoice(input.voice);
    const brief = briefSchema.parse({ style: "ugc", tone: "naturel", language: input.language, duration: 15, format: input.format, resolution: input.resolution, environment: "clips" });
    if (!allowsResolution(plan, brief.resolution)) throw new UserError(`La résolution ${brief.resolution} n'est pas disponible sur votre compte.`);
    const product = input.productId ? await own<Product>("products", input.productId, s.workspace.id) : null;
    await guard(s, { scenes: clips.map((c) => ({ line: c.line, action: "", shot: "" })), environment: "", product, character: "" });

    const brand = await brandOf(s.workspace.id), locale = language(brief.language).bcp47;
    const settings = settingsSchema.parse({ accent: brand?.primary_color, price: product ? formatPrice(product.price, product.currency, locale) : "", comparePrice: product ? formatPrice(product.compare_at_price, product.currency, locale) : "" });
    const project = ok(await admin().from("projects").insert({
      workspace_id: s.workspace.id, title: z.string().trim().max(160).parse(input.title) || product?.name || "Ma vidéo", product_id: product?.id ?? null, brief, settings,
      voice, engine: "clips", ai_content: ai,
    }).select("*").single()) as Project;
    let error: string | null;
    try {
      const rows = ok(await admin().from("scenes").insert(clips.map((c, i) => clipRow(s, project.id, i, c))).select("*")) as Scene[];
      error = await launch(project, rows, "animate");
    } catch (e) { await admin().from("projects").delete().eq("id", project.id); throw e; }
    if (error) { await admin().from("projects").delete().eq("id", project.id); throw new UserError(error); }
    refresh();
    return { id: project.id };
  });
}

/** Remplace une scène par un clip importé, ou en ajoute une quand `sceneId` est nul. Fonctionne aussi dans une vidéo IA. */
export async function putClip(projectId: string, sceneId: string | null, input: ClipInput, declaration: ClipRights) {
  return act(async (s) => {
    const stated = declared(declaration), c = clipSchema.parse(input), ai = (await showsAiCharacter(s, [c])) || stated;
    const { project, scenes } = await open(s, projectId, { idle: true });
    const scene = sceneId ? scenes.find((x) => x.id === sceneId) : null;
    if (sceneId && !scene) throw new UserError("Scène introuvable.");
    if (!scene && scenes.length >= 12) throw new UserError("Douze scènes au maximum.");
    const product = project.product_id ? await own<Product>("products", project.product_id, s.workspace.id) : null;
    await guard(s, { scenes: [{ line: c.line, action: "", shot: "" }], environment: "", product, character: "" });
    const row = clipRow(s, projectId, scene ? scene.position : Math.max(-1, ...scenes.map((x) => x.position)) + 1, c);
    const saved = ok(await (scene
      ? admin().from("scenes").update({ ...row, clip_path: null, audio_path: null, words: null }).eq("id", scene.id)
      : admin().from("scenes").insert(row)).select("*").single()) as Scene;
    if (ai && !project.ai_content) done(await admin().from("projects").update({ ai_content: true }).eq("id", projectId));
    const error = await launch(project, [saved], "animate");
    if (error) throw new UserError(error);
    refresh();
  });
}
