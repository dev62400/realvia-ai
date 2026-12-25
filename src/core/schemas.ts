import { z } from "zod";
import { CHARACTER, DURATIONS, MAX_AGE, MIN_AGE, RESOLUTIONS } from "./catalog";

const ids = (list: readonly { id: string }[]) => z.string().refine((v) => list.some((x) => x.id === v), "Choix inconnu");
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const voiceSchema = z.object({
  provider: z.enum(["elevenlabs", "google", "libre", "sandbox"]),
  id: z.string().min(1).max(80).regex(/^[\w-]+$/),
  name: z.string().max(80),
});
export type Voice = z.infer<typeof voiceSchema>;

export const attributesSchema = z.object({
  gender: ids(CHARACTER.gender), age: z.coerce.number().int().min(MIN_AGE).max(MAX_AGE), skin: ids(CHARACTER.skin), build: ids(CHARACTER.build),
  hairCut: ids(CHARACTER.hairCut), hairColor: ids(CHARACTER.hairColor), eyes: ids(CHARACTER.eyes), outfit: ids(CHARACTER.outfit),
  accessories: ids(CHARACTER.accessories), makeup: ids(CHARACTER.makeup), personality: ids(CHARACTER.personality), expression: ids(CHARACTER.expression),
  accent: z.string().trim().max(60).default(""), details: z.string().trim().max(300).default(""),
});
export type Attributes = z.infer<typeof attributesSchema>;

export const briefSchema = z.object({
  style: z.string().max(40), tone: z.string().max(40), language: z.enum(["fr", "en", "es", "de", "it", "pt", "nl", "pl"]),
  duration: z.coerce.number().refine((n): n is (typeof DURATIONS)[number] => (DURATIONS as readonly number[]).includes(n)),
  format: z.enum(["9:16", "4:5", "1:1", "16:9"]), resolution: z.enum(RESOLUTIONS),
  environment: z.string().max(40), environmentPrompt: z.string().trim().max(400).default(""),
});
export type Brief = z.infer<typeof briefSchema>;

export const settingsSchema = z.object({
  captions: z.enum(["impact", "pilule", "sobre", "aucun"]).default("impact"),
  captionPosition: z.enum(["bas", "centre", "haut"]).default("bas"),
  accent: hex.default("#7C5CFF"),
  logo: z.boolean().default(true),
  price: z.string().trim().max(20).default(""),
  comparePrice: z.string().trim().max(20).default(""),
  offer: z.string().trim().max(40).default(""),
  offerTiming: z.enum(["fin", "toujours"]).default("fin"),
  musicPath: z.string().max(200).nullable().default(null),
  musicVolume: z.coerce.number().min(0).max(1).default(0.25),
  /** Cadrage des clips importés : recadrés pour remplir l'image, ou entiers sur fond flou. */
  clipFit: z.enum(["remplir", "entier"]).default("remplir"),
  disclosurePosition: z.enum(["haut-gauche", "haut-droite", "bas-gauche"]).default("haut-gauche"),
});
export type Settings = z.infer<typeof settingsSchema>;

export const sceneInputSchema = z.object({
  kind: z.enum(["talking", "broll"]), line: z.string().trim().max(220), action: z.string().trim().max(400), shot: z.string().trim().max(200),
  seconds: z.coerce.number().min(2).max(15),
});
export type SceneInput = z.infer<typeof sceneInputSchema>;

export const variantSchema = z.object({
  angle: z.string().max(200), hook: z.string().max(300), problem: z.string().max(400), solution: z.string().max(400), cta: z.string().max(200),
  scenes: z.array(sceneInputSchema.extend({ line: z.string().trim().max(400) })).min(1).max(12),
});
export type Variant = z.infer<typeof variantSchema>;

export const analysisSchema = z.object({
  name: z.string(), category: z.string(), visual_identity: z.string(), inscriptions: z.array(z.string()), colors: z.array(z.string()),
  size_hint: z.string(), handling: z.string(), claims: z.array(z.string()), audience: z.string(), problem: z.string(),
  restricted: z.boolean(), restricted_reason: z.string(),
});
export type Analysis = z.infer<typeof analysisSchema>;

/** `z` : fin de la scène, portée par son dernier mot. Un sous-titre ne franchit jamais cette limite. */
export type Word = { t: string; s: number; e: number; z?: number };
