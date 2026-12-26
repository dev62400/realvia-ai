import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import { frameSize, language } from "../src/core/catalog";
import { admin, done, getMedia, ok, putMedia } from "../src/core/db";
import { estimateWords } from "../src/core/media/captions";
import { ClipError, declaresAi, isImage, normaliseClip, photoClip, photoSeconds } from "../src/core/media/clips";
import { compose, type Segment } from "../src/core/media/compose";
import { ffmpeg, probe, speechSpan, withTemp } from "../src/core/media/ffmpeg";
import { advance, loadProject, setProject, setScene } from "../src/core/pipeline";
import { planOf } from "../src/core/plans";
import { clampClip } from "../src/core/pricing";
import * as P from "../src/core/prompts";
import { image, pollClip, ProviderError, speak, submitClip, submitTalking, type Media, type VideoTask } from "../src/core/providers";
import { analyseProduct, toEnglish } from "../src/core/services";
import type { BrandKit, Character, Product, Project, Scene, Workspace } from "../src/core/types";
import { record, track, type Ctx } from "../src/core/usage";

export type Job = { id: string; workspace_id: string; type: string; project_id: string | null; scene_id: string | null; target_id: string; attempts: number; max_attempts: number; provider_state: VideoTask | null };

const ctxOf = (j: Job): Ctx => ({ workspaceId: j.workspace_id, projectId: j.project_id, jobId: j.id });
const load = async <T>(table: string, id: string | null): Promise<T | null> => (id ? ((await admin().from(table).select("*").eq("id", id).maybeSingle()).data as T | null) : null);

/** Réencode toute image importée : format sûr, sans métadonnées, taille raisonnable pour les moteurs. */
export async function normalise(bytes: Buffer, max = 1536): Promise<Media> {
  try {
    return { bytes: await sharp(bytes, { limitInputPixels: 80_000_000 }).rotate().resize(max, max, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 90 }).toBuffer(), mime: "image/jpeg" };
  } catch { throw new ProviderError("Une des images est illisible. Utilisez un fichier JPG, PNG ou WebP.", false); }
}
const loadImages = (paths: string[], max?: number) => Promise.all(paths.map(async (p) => normalise(await getMedia(p), max)));

async function productAnalyze(job: Job) {
  const p = ok(await admin().from("products").select("*").eq("id", job.target_id).single()) as Product;
  const base = `${p.workspace_id}/products/${p.id}`;
  let images = p.images;
  // Une vidéo produit fournit des vues supplémentaires quand les photos manquent.
  if (p.video_path && images.length < 4) {
    const video = await getMedia(p.video_path);
    const frames = await withTemp(async (dir) => {
      await writeFile(`${dir}/v`, video);
      const info = await probe(`${dir}/v`, true).catch(() => null);
      if (!info?.hasVideo) throw new ProviderError("La vidéo du produit est illisible.", false);
      const out: string[] = [];
      for (const [i, at] of [0.2, 0.5, 0.8].entries()) {
        await ffmpeg(["-ss", String(info.duration * at), "-i", `${dir}/v`, "-frames:v", "1", "-q:v", "2", `${dir}/${i}.jpg`], 60_000);
        out.push(await putMedia(`${base}/video-${i}.jpg`, await readFile(`${dir}/${i}.jpg`), "image/jpeg"));
      }
      return out;
    });
    images = [...images.filter((i) => !frames.includes(i)), ...frames];
  }
  if (!images.length) throw new ProviderError("Ajoutez au moins une photo du produit.", false);
  const clean = await loadImages(images);
  const paths = await Promise.all(clean.map((m, i) => putMedia(`${base}/ref-${i}.jpg`, m.bytes, m.mime)));
  const analysis = await analyseProduct(ctxOf(job), p, clean.slice(0, 5));
  if (analysis?.restricted) throw new ProviderError(`Ce produit ne peut pas être promu sur Realvia : ${analysis.restricted_reason}`, false);
  done(await admin().from("products").update({ images: paths, analysis, claims: p.claims.length ? p.claims : (analysis?.claims ?? []).slice(0, 12), status: "ready", error: null }).eq("id", p.id));
}

async function characterGenerate(job: Job) {
  const c = ok(await admin().from("characters").select("*").eq("id", job.target_id).single()) as Character;
  const ctx = ctxOf(job), base = `${c.workspace_id}/characters/${c.id}`;
  let portrait: Media;
  if (c.portrait_path) portrait = { bytes: await getMedia(c.portrait_path), mime: "image/jpeg" };
  else {
    portrait = await track(ctx, "image", () => image({ prompt: P.portraitPrompt(c.attributes, c.identity_prompt), refs: [], aspect: "3:4", size: "2K", label: c.name }, c.sandbox ? "sandbox" : undefined));
    const path = await putMedia(`${base}/portrait.jpg`, (await normalise(portrait.bytes, 2048)).bytes, "image/jpeg");
    done(await admin().from("characters").update({ portrait_path: path }).eq("id", c.id));
  }
  const sheet = await track(ctx, "image", () => image({ prompt: P.sheetPrompt(c.identity_prompt), refs: [portrait], aspect: "16:9", size: "2K", label: `${c.name}, planche` }, c.sandbox ? "sandbox" : undefined));
  const sheet_path = await putMedia(`${base}/planche.jpg`, (await normalise(sheet.bytes, 2048)).bytes, "image/jpeg");
  done(await admin().from("characters").update({ sheet_path, status: "ready", error: null }).eq("id", c.id));
}

async function sceneContext(job: Job) {
  const { project, scenes } = await loadProject(job.project_id!);
  const scene = scenes.find((s) => s.id === job.scene_id);
  if (!scene) throw new ProviderError("Cette scène a été supprimée.", false);
  const [product, character] = await Promise.all([load<Product>("products", project.product_id), load<Character>("characters", project.character_id)]);
  if (!character) throw new ProviderError("Le personnage de ce projet a été supprimé.", false);
  return { project, scene, product, character };
}

async function sceneKeyframe(job: Job) {
  const { project, scene, product, character } = await sceneContext(job);
  const ctx = ctxOf(job), { brief } = project;
  const chars = await loadImages([character.portrait_path, character.sheet_path].filter((p): p is string => !!p), 1280);
  const prods = product ? await loadImages(product.images.slice(0, 3), 1280) : [];
  const en = await toEnglish(ctx, scene.action, scene.shot);
  const prompt = P.keyframePrompt({ scene, ...en, identity: character.identity_prompt, brief, product, refs: { character: chars.length, product: prods.length } });
  // Les moteurs vidéo ne produisent que du 9:16 ou du 16:9 : les formats 4:5 et 1:1 sont recadrés au montage.
  const aspect = brief.format === "16:9" ? "16:9" : "9:16";
  const img = await track(ctx, "image", () => image({ prompt, refs: [...chars, ...prods], aspect, size: brief.resolution === "4k" ? "2K" : "1K", label: `scène ${scene.position + 1}` }, project.engine));
  const path = await putMedia(`${project.workspace_id}/projects/${project.id}/${scene.id}-image-${job.id}.jpg`, (await normalise(img.bytes, 2048)).bytes, "image/jpeg");
  await setScene(scene.id, { keyframe_path: path, status: "keyframe_ready", error: null });
  await advance(project.id);
}

/** Convertit la voix en WAV propre : silences de bord retirés, durée minimale garantie pour l'animation du visage. */
async function prepareVoice(audio: Media, words: Scene["words"], text: string, minSeconds: number) {
  return withTemp(async (dir) => {
    await writeFile(`${dir}/in`, audio.bytes);
    const total = (await probe(`${dir}/in`)).duration;
    const span = await speechSpan(`${dir}/in`, total);
    const from = Math.max(0, Math.min(span.start, words?.[0]?.s ?? span.start) - 0.12);
    const to = Math.min(total, Math.max(span.end, words?.at(-1)?.e ?? 0) + 0.2);
    const len = to - from;
    await ffmpeg(["-ss", from.toFixed(3), "-t", len.toFixed(3), "-i", `${dir}/in`, "-af", "aresample=44100,loudnorm=I=-16:TP=-1.5", "-ar", "44100", "-ac", "1", `${dir}/voice.wav`]);
    await ffmpeg(["-i", `${dir}/voice.wav`, "-af", `apad=whole_dur=${Math.max(minSeconds, len).toFixed(3)}`, "-ar", "44100", "-ac", "1", `${dir}/drive.wav`]);
    const shifted = words ? words.map((w) => ({ t: w.t, s: Math.max(0, w.s - from), e: w.e - from })) : estimateWords(text, Math.max(0, span.start - from), span.end - from);
    return { voice: await readFile(`${dir}/voice.wav`), drive: await readFile(`${dir}/drive.wav`), duration: len, words: shifted };
  });
}

async function waitForClip(task: VideoTask): Promise<Buffer> {
  for (let i = 0, cuts = 0; i < 400; i++) {
    try {
      const r = await pollClip(task);
      cuts = 0;
      if (r.state === "done") return r.video;
    } catch (e) {
      if (!(e instanceof ProviderError && e.transient) || ++cuts > 6) throw e;
    }
    await new Promise((res) => setTimeout(res, i < 5 ? 1500 : 5000));
  }
  throw new ProviderError("Le moteur vidéo met trop de temps à répondre.", true, "", true);
}

async function sceneAnimate(job: Job) {
  const own = await loadProject(job.project_id!), mine = own.scenes.find((s) => s.id === job.scene_id);
  if (mine?.source_path) return sceneImport(job, own.project, mine);
  const { project, scene, character } = await sceneContext(job);
  const ctx = ctxOf(job), { brief, engine } = project;
  if (!scene.keyframe_path) throw new ProviderError("Générez d'abord l'image de cette scène.", false);
  const base = `${project.workspace_id}/projects/${project.id}/${scene.id}`;
  if (engine === "images") return scenePhoto(job, project, scene);
  let { audio_path, words } = scene;
  let task = job.provider_state;

  if (!task) {
    const { action } = await toEnglish(ctx, scene.action, "");
    const frame = { bytes: await getMedia(scene.keyframe_path), mime: "image/jpeg" };
    if (engine === "natif") {
      audio_path = null; words = null;
      const seconds = clampClip(scene.line ? scene.line.length / 15 + 0.8 : scene.target_seconds);
      task = await submitClip({ prompt: P.nativePrompt({ action, line: scene.line, kind: scene.kind, brief, attributes: character.attributes }), image: frame, seconds, format: brief.format, resolution: brief.resolution }, engine);
    } else {
      let voice: Awaited<ReturnType<typeof prepareVoice>> | null = null;
      if (scene.line.trim()) {
        const raw = await track(ctx, "voix", () => speak(project.voice.provider, { text: scene.line, voiceId: project.voice.id, language: language(brief.language).bcp47, direction: P.voiceDirection(brief, character.attributes) }));
        voice = await prepareVoice(raw.audio, raw.words, scene.line, 4.05);
        if (voice.duration > 14.7) throw new ProviderError("Cette réplique dure plus de 15 secondes. Raccourcissez-la ou répartissez-la sur deux scènes.", false);
        audio_path = await putMedia(`${base}-voix-${job.id}.wav`, voice.voice, "audio/wav");
        words = voice.words;
      } else { audio_path = null; words = null; }
      task = engine === "studio" && scene.kind === "talking" && voice
        ? await submitTalking({ prompt: P.talkingPrompt(action, brief, character.attributes.personality), image: frame, audio: { bytes: voice.drive, mime: "audio/wav" }, seconds: Math.max(4.05, voice.duration) })
        : await submitClip({ prompt: P.brollPrompt(action, brief), image: frame, seconds: clampClip(voice ? voice.duration + 0.3 : scene.target_seconds), format: brief.format, resolution: brief.resolution }, engine);
    }
    // Enregistré avant d'attendre : après un redémarrage, on reprend la tâche payée au lieu d'en relancer une.
    done(await admin().from("jobs").update({ provider_state: task }).eq("id", job.id));
    await setScene(scene.id, { audio_path, words });
  }

  const t0 = Date.now();
  let video: Buffer;
  try { video = await waitForClip(task); }
  catch (e) {
    await record(ctx, { ...task.usage, costUsd: 0 }, false, Date.now() - t0, e instanceof Error ? e.message : String(e));
    // Échec chez le fournisseur : la prochaine tentative doit repartir d'une nouvelle tâche. Une simple coupure réseau, non.
    if (e instanceof ProviderError && !e.transient) done(await admin().from("jobs").update({ provider_state: null }).eq("id", job.id));
    throw e;
  }
  await record(ctx, task.usage, true, Date.now() - t0);

  const meta = await withTemp(async (dir) => {
    await writeFile(`${dir}/c.mp4`, video);
    const p = await probe(`${dir}/c.mp4`);
    const span = !audio_path && scene.line && p.hasAudio ? await speechSpan(`${dir}/c.mp4`, p.duration) : null;
    return { duration: p.duration, words: span ? estimateWords(scene.line, span.start, span.end) : words };
  });
  const clip_path = await putMedia(`${base}-clip-${job.id}.mp4`, video, "video/mp4");
  await setScene(scene.id, { clip_path, clip_duration: meta.duration, words: meta.words, trim_start: 0, trim_end: 0, status: "ready", error: null });
  await advance(project.id);
}

/** Moteur « images » : l'image Nano Banana de la scène, un zoom lent et une voix libre. Aucun appel payant ici. */
async function scenePhoto(job: Job, project: Project, scene: Scene) {
  const base = `${project.workspace_id}/projects/${project.id}/${scene.id}`, { brief } = project;
  let voice: Awaited<ReturnType<typeof prepareVoice>> | null = null, audio_path: string | null = null;
  if (scene.line.trim()) {
    const said = await track(ctxOf(job), "voix", () => speak(project.voice.provider, { text: scene.line, voiceId: project.voice.id, language: language(brief.language).bcp47, direction: "" }));
    voice = await prepareVoice(said.audio, said.words, scene.line, 0);
    audio_path = await putMedia(`${base}-voix-${job.id}.wav`, voice.voice, "audio/wav");
  }
  const seconds = voice ? Math.max(2.5, Math.ceil((voice.duration + 0.5) * 10) / 10) : Math.max(2.5, Math.min(6, Number(scene.target_seconds)));
  const clip = await withTemp(async (dir) => {
    await writeFile(`${dir}/p.jpg`, await getMedia(scene.keyframe_path!));
    await photoClip(`${dir}/p.jpg`, `${dir}/c.mp4`, brief.format, brief.resolution, seconds, scene.position % 2 === 1, true);
    return { bytes: await readFile(`${dir}/c.mp4`), duration: (await probe(`${dir}/c.mp4`)).duration };
  });
  const clip_path = await putMedia(`${base}-clip-${job.id}.mp4`, clip.bytes, "video/mp4");
  await setScene(scene.id, { clip_path, clip_duration: clip.duration, audio_path, words: voice?.words ?? null, trim_start: 0, trim_end: 0, status: "ready", error: null });
  await advance(project.id);
}

/** Clip fourni par l'utilisateur : converti une fois, puis seuls les sous-titres sont recalculés. */
async function sceneImport(job: Job, project: Project, scene: Scene) {
  const base = `${project.workspace_id}/projects/${project.id}/${scene.id}`;
  const photo = isImage(scene.source_path!);
  // Voix off : sur les photos, et sur les clips dont le son d'origine est coupé.
  let voiced: Awaited<ReturnType<typeof prepareVoice>> | null = null, audio_path: string | null = null;
  if (scene.line && scene.kind === "broll" && project.voice.provider === "libre") {
    const said = await track(ctxOf(job), "voix", () => speak("libre", { text: scene.line, voiceId: project.voice.id, language: language(project.brief.language).bcp47, direction: "" }));
    voiced = await prepareVoice(said.audio, said.words, scene.line, 0);
    audio_path = await putMedia(`${base}-voix-${job.id}.wav`, voiced.voice, "audio/wav");
  }
  const seconds = voiced ? Math.max(3, Math.ceil((voiced.duration + 0.6) * 10) / 10) : photoSeconds(scene.line);
  // La durée d'une photo dépend de son texte : elle fait partie du nom, pour la refaire quand le texte change.
  const clip_path = `${base}-source-${scene.source_path!.split("/").pop()!.replace(/\.\w+$/, "")}${photo ? `-${Math.round(seconds * 10)}` : ""}.mp4`;
  const fresh = scene.clip_path !== clip_path;
  const meta = await withTemp(async (dir) => {
    const file = `${dir}/c.mp4`;
    if (fresh) {
      const bytes = await getMedia(scene.source_path!);
      await writeFile(`${dir}/in`, bytes);
      try {
        if (photo) {
          const jpeg = (await normalise(bytes, 2600)).bytes, size = await sharp(jpeg).metadata(), f = frameSize(project.brief.format, "720p");
          await writeFile(`${dir}/p.jpg`, jpeg);
          // Format proche de la vidéo : on remplit l'écran. Sinon l'image reste entière sur un fond flou.
          const ratio = size.width / size.height / (f.w / f.h);
          await photoClip(`${dir}/p.jpg`, file, project.brief.format, project.brief.resolution, seconds, scene.position % 2 === 1, ratio > 0.74 && ratio < 1.35);
        } else await normaliseClip(`${dir}/in`, file, project.brief.format, project.brief.resolution);
      }
      catch (e) { throw e instanceof ProviderError ? e : e instanceof ClipError ? new ProviderError(e.message, false) : new ProviderError("Ce clip n'a pas pu être converti. Essayez un autre format, par exemple MP4.", false, e instanceof Error ? e.message : ""); }
      if (declaresAi(bytes, photo ? {} : (await probe(`${dir}/in`, true)).tags)) await setProject(project.id, { ai_content: true });
      await putMedia(clip_path, await readFile(file), "video/mp4");
    } else await writeFile(file, await getMedia(clip_path));
    const p = await probe(file);
    let keyframe_path = scene.keyframe_path;
    if (fresh) {
      await ffmpeg(["-ss", String(Math.min(0.5, p.duration / 3)), "-i", file, "-frames:v", "1", "-vf", "scale=720:-2", "-q:v", "3", `${dir}/k.jpg`], 60_000);
      keyframe_path = await putMedia(`${base}-image-${job.id}.jpg`, await readFile(`${dir}/k.jpg`), "image/jpeg");
    }
    const span = scene.kind === "talking" && p.hasAudio ? await speechSpan(file, p.duration) : { start: 0.1, end: p.duration - 0.1 };
    return { keyframe_path, clip_duration: p.duration, words: voiced ? voiced.words : scene.line ? estimateWords(scene.line, span.start, span.end) : [] };
  });
  await setScene(scene.id, { ...meta, clip_path, audio_path, ...(fresh ? { trim_start: 0, trim_end: 0 } : {}), status: "ready", error: null });
  // L'original, souvent lourd et parfois géolocalisé, n'est plus utile.
  if (fresh && !photo) await admin().storage.from("media").remove([scene.source_path!]);
  await advance(project.id);
}

async function projectRender(job: Job) {
  const { project, scenes } = await loadProject(job.target_id);
  const ws = ok(await admin().from("workspaces").select("*").eq("id", project.workspace_id).single()) as Workspace;
  const brand = (await admin().from("brand_kits").select("*").eq("workspace_id", ws.id).maybeSingle()).data as BrandKit | null;
  if (scenes.some((s) => !s.clip_path)) throw new ProviderError("Toutes les scènes ne sont pas prêtes.", false);
  await setProject(project.id, { render_stale: false });

  await withTemp(async (dir) => {
    const segments: Segment[] = await Promise.all(scenes.map(async (s, i) => {
      await writeFile(`${dir}/c${i}.mp4`, await getMedia(s.clip_path!));
      if (s.audio_path) await writeFile(`${dir}/v${i}.wav`, await getMedia(s.audio_path));
      return { clip: `${dir}/c${i}.mp4`, voice: s.audio_path ? `${dir}/v${i}.wav` : null, words: s.words ?? [], trimStart: Number(s.trim_start), trimEnd: Number(s.trim_end), own: !!s.source_path || project.engine === "images", mute: !!s.source_path && s.kind === "broll" };
    }));
    let logo: string | null = null, music: string | null = null;
    if (project.settings.logo && brand?.logo_path) {
      logo = `${dir}/logo.png`;
      await writeFile(logo, await sharp(await getMedia(brand.logo_path)).resize(600, 600, { fit: "inside" }).png().toBuffer());
    }
    if (project.settings.musicPath) {
      music = `${dir}/music`;
      await writeFile(music, await getMedia(project.settings.musicPath));
      if (!(await probe(music, true).catch(() => null))?.hasAudio) throw new ProviderError("Le fichier de musique est illisible.", false);
    }
    const watermark = project.engine !== "sandbox" && planOf(ws.plan).watermark && !ok(await admin().rpc("is_unlimited", { p_workspace: ws.id }));
    const out = await compose({ dir, segments, format: project.brief.format, resolution: project.brief.resolution, settings: project.settings, language: project.brief.language, logo, music, watermark, disclose: project.engine !== "clips" || project.ai_content ? "video" : scenes.some((s) => s.audio_path) ? "voix" : false });
    const base = `${project.workspace_id}/projects/${project.id}/rendu-${job.id}`;
    const [output_path, poster_path] = await Promise.all([putMedia(`${base}.mp4`, await readFile(out.file), "video/mp4"), putMedia(`${base}.jpg`, await readFile(out.poster), "image/jpeg")]);
    await setProject(project.id, { output_path, poster_path, output_duration: out.duration, status: "ready", error: null });
  });
}

export const handlers: Record<string, (job: Job) => Promise<void>> = {
  product_analyze: productAnalyze, character_generate: characterGenerate, scene_keyframe: sceneKeyframe, scene_animate: sceneAnimate, project_render: projectRender,
};

/** Échec définitif : l'élément concerné l'affiche, et l'utilisateur peut relancer. */
export async function onFailure(job: Job, message: string) {
  const patch = { status: "failed", error: message };
  if (job.type === "product_analyze") done(await admin().from("products").update(patch).eq("id", job.target_id));
  else if (job.type === "character_generate") done(await admin().from("characters").update(patch).eq("id", job.target_id));
  else if (job.type === "project_render") await setProject(job.target_id, { status: "failed", error: message } satisfies Partial<Project>);
  else if (job.scene_id && job.project_id) { await setScene(job.scene_id, { status: "failed", error: message }); await advance(job.project_id); }
}
