import { z } from "zod";
import { labelOf, SCENES_FOR, STYLES, TONES, language, type Duration } from "./catalog";
import { checkText, type Issue } from "./compliance";
import { env } from "./env";
import * as P from "./prompts";
import { ProviderError, structured, type Media } from "./providers";
import { analysisSchema, variantSchema, type Analysis, type Variant } from "./schemas";
import type { BrandKit, Product } from "./types";
import { track, type Ctx } from "./usage";

async function ask<T>(ctx: Ctx, operation: string, schema: z.ZodType<T>, o: { system: string; prompt: string; json: object; images?: Media[] }): Promise<T> {
  const raw = await track(ctx, operation, () => structured({ system: o.system, prompt: o.prompt, schema: o.json, images: o.images, operation }));
  const r = schema.safeParse(raw);
  if (!r.success) throw new ProviderError("Le modèle de texte a renvoyé une réponse incomplète.", true, r.error.issues[0]?.path.join("."));
  return r.data;
}

export async function analyseProduct(ctx: Ctx, p: Pick<Product, "name" | "description">, images: Media[]): Promise<Analysis | null> {
  if (!env.google) return null;
  return ask(ctx, "analyse produit", analysisSchema, { system: P.ANALYSIS_SYSTEM, json: P.analysisJsonSchema, images, prompt: JSON.stringify({ name: p.name, description: p.description }) });
}

export type ScriptBrief = { style: string; tone: string; language: string; duration: Duration; notes: string };

export async function writeScripts(ctx: Ctx, brief: ScriptBrief, product: Product, brand: BrandKit | null): Promise<Variant[]> {
  if (!env.google) {
    if (env.sandbox) return sandboxScripts(brief, product);
    throw new ProviderError("Le générateur de scripts nécessite une clé Google Gemini. Vous pouvez écrire le script vous-même.", false);
  }
  const prompt = JSON.stringify({
    language: language(brief.language).english, style: STYLES.find((s) => s.id === brief.style)?.prompt, tone: TONES.find((t) => t.id === brief.tone)?.prompt,
    product: { name: product.name, category: product.analysis?.category, handling: product.analysis?.handling, audience: product.analysis?.audience, problem: product.analysis?.problem },
    verified_facts: product.claims,
    brand: brand ? { name: brand.name, guidelines: brand.guidelines, banned_words: brand.banned_words } : null,
    marketing_notes: brief.notes,
  });
  const run = (extra = "") => ask(ctx, "script", z.object({ variants: z.array(variantSchema).min(1) }), { system: P.scriptSystem(brief.duration) + extra, prompt, json: P.scriptsJsonSchema });
  const blocked = (vs: Variant[]) => vs.flatMap((v) => checkText(v.scenes.map((s) => s.line).join(" "), brand?.banned_words).filter((i) => i.level === "block"));
  let { variants } = await run();
  const bad = blocked(variants);
  if (bad.length) variants = (await run(`\nA previous draft was rejected for these excerpts, avoid them and anything similar: ${bad.map((b) => `"${b.excerpt}"`).join(", ")}.`)).variants;
  const n = SCENES_FOR[brief.duration];
  return variants.map((v) => ({ ...v, scenes: v.scenes.slice(0, n).map((s) => ({ ...s, line: s.line.slice(0, 220) })) }));
}

/** Contrôle avant dépense : règles fixes toujours, modèle de langage quand il est disponible. */
export async function review(ctx: Ctx, o: { lines: string[]; directions: string[]; facts: string[]; bannedWords?: string[]; character?: string }): Promise<Issue[]> {
  const fixed = checkText(o.lines.join(" "), o.bannedWords);
  if (!env.google || fixed.some((i) => i.level === "block")) return fixed;
  const issue = z.object({ level: z.enum(["block", "warn"]), message: z.string(), excerpt: z.string() });
  const r = await ask(ctx, "contrôle", z.object({ issues: z.array(issue) }), { system: P.MODERATION_SYSTEM, json: P.moderationJsonSchema, prompt: JSON.stringify({ script: o.lines, visual_directions: o.directions, character: o.character ?? "", verified_facts: o.facts }) });
  return [...fixed, ...r.issues];
}

export async function translateLines(ctx: Ctx, target: string, lines: string[], offer: string): Promise<{ lines: string[]; offer: string }> {
  if (!env.google) throw new ProviderError("La traduction nécessite une clé Google Gemini.", false);
  const r = await ask(ctx, "traduction", z.object({ lines: z.array(z.string()), offer: z.string() }), { system: P.translateSystem(target), json: P.translateJsonSchema, prompt: JSON.stringify({ lines, offer }) });
  if (r.lines.length !== lines.length) throw new ProviderError("La traduction est incomplète. Réessayez.", true);
  return { lines: r.lines.map((l, i) => l.slice(0, Math.max(220, lines[i]!.length * 2))), offer: r.offer.slice(0, 40) };
}

/** Les moteurs visuels suivent mieux l'anglais (OmniHuman n'accepte pas le français). */
export async function toEnglish(ctx: Ctx, action: string, shot: string): Promise<{ action: string; shot: string }> {
  if (!env.google || !(action + shot).trim()) return { action, shot };
  return ask(ctx, "directions", z.object({ action: z.string(), shot: z.string() }), { system: P.ENGLISH_SYSTEM, json: P.englishJsonSchema, prompt: JSON.stringify({ action, shot }) });
}

function sandboxScripts(b: ScriptBrief, p: Product): Variant[] {
  const facts = p.claims.length ? p.claims : ["un produit à découvrir de près"];
  const lines = (hook: string, i: number) => [hook, `Voici ${p.name}.`, facts[i % facts.length]!, facts[(i + 1) % facts.length]!, "Regardez comme c'est simple à prendre en main."];
  return [["Vous cherchez quelque chose de vraiment pratique ?", "Le besoin"], ["Regardez bien ce détail.", "Le détail produit"], ["Et si vous simplifiiez votre quotidien ?", "La question ouverte"]].map(([hook, angle], i) => {
    const n = SCENES_FOR[b.duration], all = lines(hook!, i);
    const scenes = Array.from({ length: n }, (_, k) => ({
      kind: k % 2 ? ("broll" as const) : ("talking" as const), line: (n > 1 && k === n - 1 ? "Découvrez-le dès maintenant sur notre boutique." : all[k % all.length]!).slice(0, 200),
      action: k % 2 ? "Les mains font tourner le produit pour montrer ses détails" : "Le personnage tient le produit à hauteur du visage", shot: k % 2 ? "Gros plan" : "Plan buste, format selfie", seconds: Math.max(3, Math.round(b.duration / n)),
    }));
    return { angle: `${angle} (texte factice, style ${labelOf(STYLES, b.style)})`, hook: hook!, problem: "Besoin générique du bac à sable", solution: p.name, cta: "Découvrez-le dès maintenant", scenes };
  });
}
