"use server";
import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { z } from "zod";
import { language, TONES, type Duration } from "@/core/catalog";
import { admin, browserUrl, done, enqueue, getMedia, moveCredits, ok, putMedia, type NewJob } from "@/core/db";
import { env } from "@/core/env";
import { declaresAi } from "@/core/media/clips";
import { fetchPublic } from "@/core/net";
import { LAUNCH_ERRORS } from "@/core/pipeline";
import { ANALYSIS_CREDITS, CHARACTER_CREDITS, SCRIPT_CREDITS } from "@/core/pricing";
import { identityPrompt } from "@/core/prompts";
import { capabilities, listVoices, speak } from "@/core/providers";
import { attributesSchema, variantSchema, voiceSchema, type Attributes, type Variant, type Voice } from "@/core/schemas";
import { review, writeScripts } from "@/core/services";
import { importShopify } from "@/core/shopify";
import type { BrandKit, Character, Product, Script } from "@/core/types";
import { track } from "@/core/usage";
import { act, UserError } from "../action";
import { own, planFor, type Session } from "../session";

const refresh = () => revalidatePath("/app", "layout");
const start = async (s: Session, reason: string, jobs: NewJob[]) => {
  const r = await enqueue(s.workspace.id, reason, jobs);
  if (r !== "ok") throw new UserError(LAUNCH_ERRORS[r]);
};

// Fichiers : l'envoi va directement au stockage privé, vers un chemin choisi par le serveur ------------
const KINDS = {
  image: { ext: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }, max: 20 },
  video: { ext: { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" }, max: 150 },
  audio: { ext: { "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/mp4": "m4a", "audio/x-m4a": "m4a" }, max: 30 },
} as const;
export async function createUpload(kind: keyof typeof KINDS, type: string, size: number) {
  return act(async (s) => {
    const k = KINDS[kind];
    const ext = (k?.ext as Record<string, string> | undefined)?.[type];
    if (!ext) throw new UserError("Format de fichier non pris en charge.");
    const max = kind === "video" ? env.maxClipMb : k.max;
    if (!(size > 0) || size > max * 1024 * 1024) throw new UserError(`Fichier trop lourd : ${max} Mo au maximum.${kind === "video" ? " Raccourcissez le clip ou filmez en 1080p à 30 images par seconde." : ""}`);
    const path = `${s.workspace.id}/uploads/${crypto.randomUUID()}.${ext}`;
    const { data, error } = await admin().storage.from("media").createSignedUploadUrl(path);
    if (error) throw new Error(error.message);
    return { path, url: browserUrl(data.signedUrl) };
  });
}
const uploaded = (s: Session, path: string) => {
  if (!path.startsWith(`${s.workspace.id}/uploads/`) || path.includes("..")) throw new UserError("Fichier inconnu.");
  return path;
};

// Produits ----------------------------------------------------------------------------------------------
export async function createProduct(input: { url: string; name: string; description: string; price: string; images: string[]; video: string | null }) {
  return act(async (s) => {
    const v = z.object({ url: z.string().trim().max(600), name: z.string().trim().max(160), description: z.string().trim().max(6000), price: z.string().trim().max(20), images: z.array(z.string().max(200)).max(6), video: z.string().max(200).nullable() }).parse(input);
    const id = crypto.randomUUID(), base = `${s.workspace.id}/products/${id}`;
    let row = { name: v.name, description: v.description, price: v.price || null, compare_at_price: null as string | null, currency: v.price ? "EUR" : null, source_url: null as string | null, images: v.images.map((p) => uploaded(s, p)) };
    if (v.url) {
      const p = await importShopify(v.url).catch((e: Error) => { throw new UserError(e.message); });
      const files = await Promise.allSettled(p.images.map((u) => fetchPublic(u, { maxBytes: 20_000_000, accept: "image/*" })));
      const remote: string[] = [];
      for (const [i, f] of files.entries()) if (f.status === "fulfilled" && /^image\/(jpeg|png|webp)/.test(f.value.type)) remote.push(await putMedia(`${base}/import-${i}`, f.value.bytes, f.value.type.split(";")[0]!));
      row = { name: v.name || p.name, description: v.description || p.description, price: v.price || p.price, compare_at_price: p.compareAt, currency: p.currency ?? "EUR", source_url: p.url, images: [...row.images, ...remote].slice(0, 6) };
    }
    if (!row.name) throw new UserError("Donnez un nom au produit.");
    if (!row.images.length && !v.video) throw new UserError("Ajoutez au moins une photo ou une vidéo du produit.");
    done(await admin().from("products").insert({ id, workspace_id: s.workspace.id, ...row, video_path: v.video ? uploaded(s, v.video) : null }));
    const r = await enqueue(s.workspace.id, `Analyse · ${row.name}`, [{ type: "product_analyze", target_id: id, credits: ANALYSIS_CREDITS }]);
    if (r !== "ok") { await admin().from("products").delete().eq("id", id); throw new UserError(LAUNCH_ERRORS[r]); }
    refresh();
    return { id };
  });
}

export async function updateProduct(id: string, input: { name: string; description: string; price: string; compareAt: string; claims: string[] }) {
  return act(async (s) => {
    await own<Product>("products", id, s.workspace.id);
    const v = z.object({ name: z.string().trim().min(1, "Donnez un nom au produit.").max(160), description: z.string().trim().max(6000), price: z.string().trim().max(20), compareAt: z.string().trim().max(20), claims: z.array(z.string().trim().max(200)).max(20) }).parse(input);
    done(await admin().from("products").update({ name: v.name, description: v.description, price: v.price || null, compare_at_price: v.compareAt || null, claims: v.claims.filter(Boolean) }).eq("id", id));
    refresh();
  });
}

export async function retryItem(kind: "product" | "character", id: string) {
  return act(async (s) => {
    const table = kind === "product" ? "products" : "characters";
    const row = await own<Product | Character>(table, id, s.workspace.id);
    if (row.status !== "failed") throw new UserError("Cet élément n'est pas en échec.");
    await start(s, `Nouvel essai · ${row.name}`, [kind === "product" ? { type: "product_analyze", target_id: id, credits: ANALYSIS_CREDITS } : { type: "character_generate", target_id: id, credits: CHARACTER_CREDITS }]);
    done(await admin().from(table).update({ status: "pending", error: null }).eq("id", id));
    refresh();
  });
}

export async function deleteItem(kind: "product" | "character" | "script" | "project", id: string) {
  return act(async (s) => {
    const table = { product: "products", character: "characters", script: "scripts", project: "projects" }[kind];
    if (!table) throw new UserError("Élément inconnu.");
    const row = await own<{ status?: string }>(table, id, s.workspace.id);
    if (["pending", "storyboard", "animating", "rendering"].includes(row.status ?? "")) throw new UserError("Une génération est en cours. Attendez qu'elle se termine.");
    if (kind === "product" || kind === "character") {
      const { count } = await admin().from("projects").select("id", { count: "exact", head: true }).eq(`${kind}_id`, id).in("status", ["storyboard", "animating", "rendering"]);
      if (count) throw new UserError("Une vidéo en cours de génération l'utilise. Attendez qu'elle soit terminée.");
    }
    done(await admin().from(table).delete().eq("id", id));
    // Les fichiers suivent la ligne ; les imports sous uploads/ sont conservés car partageables entre éléments.
    if (kind !== "script") {
      const dir = `${s.workspace.id}/${table}/${id}`;
      const { data } = await admin().storage.from("media").list(dir, { limit: 1000 });
      if (data?.length) await admin().storage.from("media").remove(data.map((f) => `${dir}/${f.name}`));
    }
    refresh();
  });
}

// Personnages -------------------------------------------------------------------------------------------
async function knownVoice(v: unknown): Promise<Voice> {
  const voice = voiceSchema.parse(v);
  const known = (await listVoices()).find((x) => x.provider === voice.provider && x.id === voice.id);
  if (!known) throw new UserError("Cette voix n'est pas disponible. Choisissez-en une autre.");
  return { provider: known.provider, id: known.id, name: known.name };
}

export async function createCharacter(input: { name: string; attributes: Attributes; voice: Voice }) {
  return act(async (s) => {
    const caps = capabilities();
    if (!caps.image) throw new UserError("Aucun moteur d'image n'est configuré.");
    const name = z.string().trim().min(1, "Donnez un prénom au personnage.").max(60).parse(input.name);
    const attributes = attributesSchema.parse(input.attributes);
    const voice = await knownVoice(input.voice);
    const { count } = await admin().from("characters").select("id", { count: "exact", head: true }).eq("workspace_id", s.workspace.id);
    const plan = planFor(s);
    if ((count ?? 0) >= plan.characters) throw new UserError(`Votre offre ${plan.name} permet ${plan.characters} personnage${plan.characters > 1 ? "s" : ""}. Changez d'offre pour en créer d'autres.`);
    if (attributes.details || attributes.accent) {
      const issues = await review({ workspaceId: s.workspace.id }, { lines: [], directions: [], facts: [], character: `${name}. ${attributes.details} ${attributes.accent}` });
      const bad = issues.find((i) => i.level === "block");
      if (bad) throw new UserError(bad.message);
    }
    const id = crypto.randomUUID();
    done(await admin().from("characters").insert({ id, workspace_id: s.workspace.id, name, attributes, voice, identity_prompt: identityPrompt(attributes), sandbox: !caps.google && !caps.fal }));
    const r = await enqueue(s.workspace.id, `Personnage · ${name}`, [{ type: "character_generate", target_id: id, credits: CHARACTER_CREDITS }]);
    if (r !== "ok") { await admin().from("characters").delete().eq("id", id); throw new UserError(LAUNCH_ERRORS[r]); }
    refresh();
    return { id };
  });
}

/** Personnage à partir d'une image rapportée par l'utilisateur. Pas de description d'identité : les moteurs IA ne peuvent pas le régénérer. */
export async function createFreeCharacter(input: { name: string; path: string; voice: Voice; origin: "ia" | "reel"; confirmed: boolean }) {
  return act(async (s) => {
    const v = z.object({ name: z.string().trim().min(1, "Donnez un prénom au personnage.").max(60), path: z.string().max(200), origin: z.enum(["ia", "reel"]) }).parse(input);
    if (input.confirmed !== true) throw new UserError("Confirmez que vous pouvez utiliser cette image.");
    const voice = await knownVoice(input.voice), plan = planFor(s);
    const { count } = await admin().from("characters").select("id", { count: "exact", head: true }).eq("workspace_id", s.workspace.id);
    if ((count ?? 0) >= plan.characters) throw new UserError(`Votre offre ${plan.name} permet ${plan.characters} personnage${plan.characters > 1 ? "s" : ""}. Changez d'offre pour en créer d'autres.`);
    const from = uploaded(s, v.path), id = crypto.randomUUID(), portrait_path = `${s.workspace.id}/characters/${id}/portrait.jpg`;
    const original = await getMedia(from);
    const jpeg = await sharp(original, { limitInputPixels: 80_000_000 }).rotate().resize(2160, 2160, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer().catch(() => { throw new UserError("Cette image est illisible. Utilisez un fichier JPG, PNG ou WebP."); });
    await putMedia(portrait_path, jpeg, "image/jpeg");
    // Une image qui se déclare elle-même générée par IA le reste, quoi que dise le formulaire.
    const origin = declaresAi(original, {}) ? "ia" : v.origin;
    done(await admin().from("characters").insert({ id, workspace_id: s.workspace.id, name: v.name, attributes: { origin }, voice, identity_prompt: "", portrait_path, status: "ready" }));
    await admin().storage.from("media").remove([from]);
    refresh();
    return { id };
  });
}

export async function updateCharacterVoice(id: string, voice: Voice) {
  return act(async (s) => {
    await own("characters", id, s.workspace.id);
    done(await admin().from("characters").update({ voice: await knownVoice(voice) }).eq("id", id));
    refresh();
  });
}

const SAMPLE: Record<string, string> = {
  fr: "Bonjour ! Laissez-moi vous montrer quelque chose.", en: "Hi! Let me show you something.", es: "¡Hola! Déjame enseñarte algo.", de: "Hallo! Ich möchte dir etwas zeigen.",
  it: "Ciao! Lascia che ti mostri una cosa.", pt: "Olá! Deixa eu te mostrar uma coisa.", nl: "Hallo! Ik wil je iets laten zien.", pl: "Cześć! Chcę ci coś pokazać.",
};
/** Extrait généré une seule fois par voix et par langue, puis réutilisé par tous. */
export async function previewVoice(input: Voice, lang: string) {
  return act(async (s) => {
    const voice = await knownVoice(input);
    const l = language(lang), path = `apercus/${voice.provider}-${voice.id}-${l.id}`;
    const { data } = await admin().storage.from("media").exists(path);
    if (!data) {
      const r = await track({ workspaceId: s.workspace.id }, "aperçu voix", () => speak(voice.provider, { text: SAMPLE[l.id]!, voiceId: voice.id, language: l.bcp47, direction: `Read the quoted text aloud in ${l.english}, warm and natural. Say only the quoted text.` }));
      await putMedia(path, r.audio.bytes, r.audio.mime);
    }
    return { src: `/api/media/${path}` };
  });
}

// Scripts -----------------------------------------------------------------------------------------------
const briefInput = z.object({ productId: z.uuid(), style: z.string().max(40), tone: z.string().max(40), language: z.string().max(4), duration: z.union([z.literal(5), z.literal(10), z.literal(15), z.literal(30), z.literal(60)]), notes: z.string().trim().max(800) });
export async function generateScripts(input: { productId: string; style: string; tone: string; language: string; duration: Duration; notes: string }) {
  return act(async (s) => {
    const v = briefInput.parse(input);
    const product = await own<Product>("products", v.productId, s.workspace.id);
    const brand = (await admin().from("brand_kits").select("*").eq("workspace_id", s.workspace.id).maybeSingle()).data as BrandKit | null;
    const ref = crypto.randomUUID();
    if (!(await moveCredits(s.workspace.id, -SCRIPT_CREDITS, `Scripts · ${product.name}`, `script:${ref}`))) throw new UserError(LAUNCH_ERRORS.insufficient_credits);
    let variants: Variant[];
    try { variants = await writeScripts({ workspaceId: s.workspace.id }, v, product, brand); }
    catch (e) { await moveCredits(s.workspace.id, SCRIPT_CREDITS, "Remboursement : script non généré", `script-refund:${ref}`); throw e; }
    const title = `${product.name} · ${TONES.find((t) => t.id === v.tone)?.label ?? v.tone}`;
    const row = ok(await admin().from("scripts").insert({ workspace_id: s.workspace.id, product_id: product.id, title, brief: { style: v.style, tone: v.tone, language: v.language, duration: v.duration }, variants }).select("*").single()) as Script;
    refresh();
    return row;
  });
}

export async function saveScript(id: string, title: string, variants: Variant[]) {
  return act(async (s) => {
    await own("scripts", id, s.workspace.id);
    done(await admin().from("scripts").update({ title: z.string().trim().min(1).max(200).parse(title), variants: z.array(variantSchema).min(1).max(6).parse(variants) }).eq("id", id));
    refresh();
  });
}

// Marque ------------------------------------------------------------------------------------------------
export async function updateBrand(input: { name: string; logo: string | null; primary: string; secondary: string; tone: string; guidelines: string; bannedWords: string }) {
  return act(async (s) => {
    const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Couleur invalide.");
    const v = z.object({ name: z.string().trim().max(80), logo: z.string().max(200).nullable(), primary: hex, secondary: hex, tone: z.string().max(40), guidelines: z.string().trim().max(2000), bannedWords: z.string().max(1000) }).parse(input);
    if (v.logo && (!v.logo.startsWith(`${s.workspace.id}/uploads/`) || v.logo.includes(".."))) throw new UserError("Fichier inconnu.");
    done(await admin().from("brand_kits").upsert({ workspace_id: s.workspace.id, name: v.name, logo_path: v.logo, primary_color: v.primary, secondary_color: v.secondary, tone: v.tone, guidelines: v.guidelines, banned_words: v.bannedWords.split(",").map((w) => w.trim()).filter(Boolean).slice(0, 50), updated_at: new Date().toISOString() }));
    refresh();
  });
}
