import { env } from "../env";
import type { Engine } from "../pricing";
import * as eleven from "./elevenlabs";
import * as fal from "./fal";
import * as google from "./google";
import * as libre from "./libre";
import * as sandbox from "./sandbox";
import { ProviderError, type ClipRequest, type ImageRequest, type SpeechRequest, type VideoTask } from "./types";

export * from "./types";
export type VoiceOption = { provider: "elevenlabs" | "google" | "libre" | "sandbox"; id: string; name: string; gender: string; description: string; previewUrl: string | null };

/** Ce que la configuration actuelle permet réellement de faire. L'interface n'affiche rien d'autre. */
export function capabilities() {
  const g = !!env.google, m = !!env.googleMedia, f = !!env.fal, e = !!env.elevenlabs, s = env.sandbox;
  const engines: Engine[] = [];
  if (m && libre.available()) engines.push("images");
  if (m && f && env.aiVideo) engines.push("studio");
  if (m && env.aiVideo) engines.push("natif");
  if (s) engines.push("sandbox");
  return { google: g, fal: f, elevenlabs: e, sandbox: s, text: g, textOnly: g && !m, image: m || f || s, voice: e || m || s || libre.available(), engines, ready: engines.length > 0 };
}
export type Capabilities = ReturnType<typeof capabilities>;

export function image(r: ImageRequest & { label?: string }, engine?: Engine) {
  if (engine === "sandbox" || (!env.googleMedia && !env.fal && env.sandbox)) return sandbox.generateImage(r);
  if (env.googleMedia) return google.generateImage(r);
  if (env.fal) return fal.generateImage(r);
  throw new ProviderError("Aucun moteur d'image n'est configuré.", false);
}

export function speak(provider: string, r: SpeechRequest) {
  if (provider === "elevenlabs" && env.elevenlabs) return eleven.speak(r);
  if (provider === "google" && env.googleMedia) return google.speak(r);
  if (provider === "libre" && libre.available()) return libre.speak(r);
  if (provider === "sandbox" && env.sandbox) return sandbox.speak(r);
  throw new ProviderError("Le fournisseur de cette voix n'est plus configuré. Choisissez une autre voix.", false);
}

export const submitTalking = fal.submitTalking;

export function submitClip(r: ClipRequest, engine: Engine) {
  if (engine === "sandbox") return sandbox.submitClip(r);
  if (engine === "studio" && env.broll === "kling") return fal.submitKling(r);
  return google.submitClip(r);
}

export const pollClip = (t: VideoTask) => (t.provider === "google" ? google : t.provider === "fal" ? fal : sandbox).pollClip(t);
export const structured = google.structured;

let cache: { at: number; voices: VoiceOption[] } | null = null;
export async function listVoices(): Promise<VoiceOption[]> {
  if (cache && Date.now() - cache.at < 600_000) return cache.voices;
  const voices: VoiceOption[] = [];
  if (env.elevenlabs) voices.push(...(await eleven.listVoices().catch((e) => { console.error("Voix ElevenLabs indisponibles :", e.message); return []; })));
  if (env.googleMedia) voices.push(...google.VOICES);
  if (libre.available()) voices.push(...libre.VOICES);
  if (env.sandbox) voices.push(...sandbox.VOICES);
  cache = { at: Date.now(), voices };
  return voices;
}
