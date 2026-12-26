import type { Resolution } from "./catalog";

/**
 * Coûts fournisseurs en USD, relevés le 25/12/2026. `verified: false` = estimation prudente,
 * à recaler sur la première facture (l'admin compare coûts réels et crédits débités).
 */
export const RATES = {
  omni: { perSecond: { "720p": 0.0695, "1080p": 0.1043, "4k": 0.2085 } as Record<Resolution, number>, verified: false },
  omnihuman: { perSecond: 0.14, verified: false },
  kling: { perSecond: 0.112, verified: false },
  // Documentation officielle Google, gemini-nano-banana-2.1
  image: { "1K": 0.0336, "2K": 0.0504, "4K": 0.113, verified: true },
  elevenlabs: { per1kChars: 0.1, verified: false },
  googleTts: { per1kChars: 0.02, verified: false },
  llm: { inPerM: 1.5, outPerM: 9, verified: false },
} as const;

/** Un crédit couvre au plus 0,02 $ de coût API. Tous les prix de vente en découlent. */
export const USD_PER_CREDIT = 0.02;
/** Marge de sécurité pour les relances automatiques payées chez le fournisseur. */
const RETRY_BUFFER = 1.15;
export const toCredits = (usd: number) => Math.max(1, Math.ceil((usd * RETRY_BUFFER) / USD_PER_CREDIT));

export type Engine = "images" | "studio" | "natif" | "sandbox" | "clips";

/** Débit de parole moyen : ~15 caractères par seconde, pauses comprises. */
export const speechSeconds = (text: string) => text.trim().length / 15;
export const clampClip = (s: number) => Math.min(15, Math.max(3, Math.ceil(s)));

export type SceneCostInput = { kind: "talking" | "broll"; line: string; target_seconds: number };

export function sceneSeconds(s: SceneCostInput): number {
  const spoken = s.line.trim() ? speechSeconds(s.line) + 0.4 : 0;
  return spoken ? clampClip(Math.max(spoken, 3)) : clampClip(s.target_seconds);
}

export const keyframeUsd = (res: Resolution) => RATES.image[res === "4k" ? "2K" : "1K"] + 0.005;

export function animateUsd(s: SceneCostInput, res: Resolution, engine: Engine): number {
  if (engine === "sandbox" || engine === "clips" || engine === "images") return 0;
  const sec = sceneSeconds(s);
  if (engine === "natif") return sec * RATES.omni.perSecond[res];
  const voice = (s.line.length / 1000) * RATES.elevenlabs.per1kChars;
  return voice + (s.kind === "talking" ? Math.max(4, sec) * RATES.omnihuman.perSecond : sec * RATES.omni.perSecond[res]);
}

export const keyframeCredits = (res: Resolution) => toCredits(keyframeUsd(res));
export const animateCredits = (s: SceneCostInput, res: Resolution, engine: Engine) =>
  engine === "clips" || engine === "images" ? 0 : engine === "sandbox" ? 1 : toCredits(animateUsd(s, res, engine));

export function projectCredits(scenes: SceneCostInput[], res: Resolution, engine: Engine) {
  const storyboard = scenes.length * (engine === "sandbox" ? 1 : keyframeCredits(res));
  const animation = scenes.reduce((n, s) => n + animateCredits(s, res, engine), 0);
  return { storyboard, animation, total: storyboard + animation };
}

export const CHARACTER_CREDITS = toCredits(2 * RATES.image["2K"] + 0.01);
export const ANALYSIS_CREDITS = 1;
export const SCRIPT_CREDITS = 2;
export const TRANSLATE_CREDITS = 2;

/** Taux indicatif pour comparer des coûts API en dollars et des ventes en euros. À ajuster avec EUR_PER_USD. */
export const EUR_PER_USD = Number(process.env.EUR_PER_USD) || 0.9;

/** Repère affiché sur les offres : 15 s, trois scènes, 1080p, voix verrouillée. */
export const TYPICAL_CREDITS = projectCredits((["talking", "broll", "talking"] as const).map((kind) => ({ kind, line: "x".repeat(62), target_seconds: 5 })), "1080p", "studio").total;
