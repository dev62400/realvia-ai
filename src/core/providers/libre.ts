// Voix libres, gratuites, calculées par nos propres serveurs : Supertonic 3 (© Supertone Inc., licence OpenRAIL-M, usage commercial permis).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { env } from "../env";
import { workerAuth } from "../kick";
import { sentences, spokenText } from "../spoken";
import { ProviderError, type Result, type Speech, type SpeechRequest } from "./types";

const DIR = join(/* turbopackIgnore: true */ process.cwd(), "vendor/voix"), RATE = 44_100;
/** Sur Vercel, le modèle n'est joint qu'à `/api/voix` : les autres fonctions l'appellent, même si une partie des fichiers les a suivies. */
const here = () => !env.vercel && existsSync(join(DIR, "voice.bin"));
export const available = () => process.env.FREE_VOICES !== "0" && (env.vercel || here());

const v = (id: string, name: string, gender: string, description: string) => ({ provider: "libre" as const, id, name, gender, description, previewUrl: null });
export const VOICES = [
  v("f1", "Emma", "femme", "Équilibrée"), v("f2", "Chloé", "femme", "Claire"), v("f3", "Inès", "femme", "Posée"), v("f4", "Louise", "femme", "Lumineuse"), v("f5", "Jade", "femme", "Grave et douce"),
  v("m1", "Hugo", "homme", "Claire"), v("m2", "Lucas", "homme", "Grave"), v("m3", "Nathan", "homme", "Grave et calme"), v("m4", "Arthur", "homme", "Équilibrée"), v("m5", "Louis", "homme", "Très grave"),
];

type Audio = { samples: Float32Array; sampleRate: number };
type Engine = { generateAsync: (o: object) => Promise<Audio> };
let engine: Promise<{ tts: Engine; config: (o: object) => object }> | null = null;
/** Chargé une seule fois par processus. Le nom du module est calculé pour ne pas l'embarquer dans toutes les fonctions du site. */
function load() {
  return (engine ??= (async () => {
    const name = ["sherpa", "onnx", "node"].join("-");
    const m = await import(/* turbopackIgnore: true */ /* webpackIgnore: true */ name), s = m.default ?? m, f = (x: string) => join(DIR, x);
    const tts = new s.OfflineTts({
      model: { supertonic: { durationPredictor: f("duration_predictor.int8.onnx"), textEncoder: f("text_encoder.int8.onnx"), vectorEstimator: f("vector_estimator.int8.onnx"), vocoder: f("vocoder.int8.onnx"), ttsJson: f("tts.json"), unicodeIndexer: f("unicode_indexer.bin"), voiceStyle: f("voice.bin") }, numThreads: 2, provider: "cpu" },
      maxNumSentences: 1,
    });
    return { tts, config: (o: object) => new s.GenerationConfig(o) };
  })().catch((e) => { engine = null; throw e; }));
}

/** Son brut, 16 bits mono à 44,1 kHz. */
export async function synthesise(text: string, voiceId: string, lang: string): Promise<Buffer> {
  const sid = VOICES.findIndex((x) => x.id === voiceId);
  if (sid < 0) throw new ProviderError("Cette voix n'existe plus. Choisissez-en une autre.", false);
  const { tts, config } = await load();
  const a = await tts.generateAsync({ text, enableExternalBuffer: false, generationConfig: config({ sid, speed: 1.05, numSteps: 8, silenceScale: 0.2, extra: { lang } }) });
  const out = Buffer.alloc(a.samples.length * 2);
  for (let i = 0; i < a.samples.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, a.samples[i]!)) * 32767), i * 2);
  return out;
}

async function remote(text: string, voice: string, lang: string): Promise<Buffer> {
  for (let i = 0; ; i++) {
    const r = await fetch(`${env.appUrl}/api/voix`, { method: "POST", headers: { authorization: workerAuth(), "content-type": "application/json" }, body: JSON.stringify({ text, voice, lang }), signal: AbortSignal.timeout(58_000) }).catch(() => null);
    if (r?.ok) return Buffer.from(await r.arrayBuffer());
    if (i >= 1) throw new ProviderError("La voix n'a pas pu être créée. Réessayez dans un instant.", true, `voix ${r?.status ?? "réseau"}`);
  }
}

function wav(pcm: Buffer): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

export async function speak(r: SpeechRequest): Promise<Result<Speech>> {
  const lang = r.language.slice(0, 2), gap = Buffer.alloc(Math.round(RATE * 0.12) * 2), parts: Buffer[] = [];
  for (const s of sentences(spokenText(r.text, lang))) { if (parts.length) parts.push(gap); parts.push(await (here() ? synthesise : remote)(s, r.voiceId, lang)); }
  if (!parts.length) throw new ProviderError("Ce texte ne contient rien à lire.", false);
  const pcm = Buffer.concat(parts);
  return { value: { audio: { bytes: wav(pcm), mime: "audio/wav" }, words: null }, usage: { provider: "libre", model: "supertonic-3", operation: "voix", units: pcm.length / 2 / RATE, unit: "s", costUsd: 0 } };
}
