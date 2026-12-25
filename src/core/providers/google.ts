// API Gemini « Interactions » : scripts, vision, images, voix et vidéo avec une seule clé.
// Contrat vérifié sur @google/genai 3.12 (types officiels) et la description de l'API v1beta.
import { env } from "../env";
import { RATES } from "../pricing";
import { download, json } from "./http";
import { ProviderError, type ClipRequest, type ImageRequest, type Media, type Result, type Speech, type SpeechRequest, type VideoPoll, type VideoTask } from "./types";

const NAME = "Google";
const BASE = "https://generativelanguage.googleapis.com/v1beta";
type Content = { type: string; text?: string; data?: string; uri?: string; mime_type?: string };
type Interaction = {
  id: string; status: string; errors?: { message?: string }[];
  steps?: { type: string; content?: Content[]; error?: { message?: string } }[];
  output_image?: Content; output_audio?: Content; output_video?: Content;
  usage?: { total_input_tokens?: number; total_output_tokens?: number };
};

const headers = (): Record<string, string> => ({ "x-goog-api-key": env.google ?? "" });
const create = (body: unknown, timeoutMs = 180_000) => json<Interaction>(NAME, `${BASE}/interactions`, { headers: headers(), body, timeoutMs });
const text = (t: string): Content => ({ type: "text", text: t });
const image = (m: Media): Content => ({ type: "image", mime_type: m.mime, data: m.bytes.toString("base64") });

export function pick(i: Interaction, type: "text" | "image" | "audio" | "video"): Content | undefined {
  const direct = type === "text" ? undefined : i[`output_${type}`];
  if (direct?.data || direct?.uri) return direct;
  const all = (i.steps ?? []).filter((s) => s.type === "model_output").flatMap((s) => s.content ?? []).filter((c) => c.type === type);
  if (type === "text") return all.length ? { type, text: all.map((c) => c.text ?? "").join("") } : undefined;
  return all.at(-1);
}

function failure(i: Interaction): ProviderError {
  const detail = [...(i.errors ?? []), ...(i.steps ?? []).map((s) => s.error)].map((e) => e?.message).filter(Boolean).join(" ; ") || `statut ${i.status}`;
  const refused = /safety|policy|prohibited|blocked/i.test(detail);
  return new ProviderError(refused ? "Contenu refusé par les règles du moteur. Modifiez le texte ou l'image." : "La génération a échoué chez Google.", !refused, detail);
}

async function media(i: Interaction, type: "image" | "audio" | "video"): Promise<Media> {
  const c = pick(i, type);
  if (c?.data) return { bytes: Buffer.from(c.data, "base64"), mime: c.mime_type ?? "application/octet-stream" };
  if (c?.uri) return { bytes: await download(NAME, c.uri, /(^|\.)googleapis\.com$/, headers()), mime: c.mime_type ?? "application/octet-stream" };
  throw failure(i);
}

export async function structured(o: { system: string; prompt: string; images?: Media[]; schema: object; operation: string }): Promise<Result<unknown>> {
  const i = await create({
    model: env.models.text, system_instruction: o.system, store: false,
    input: [text(o.prompt), ...(o.images ?? []).map(image)],
    response_format: { type: "text", mime_type: "application/json", schema: o.schema },
    generation_config: { thinking_level: "low" },
  });
  const raw = pick(i, "text")?.text;
  if (!raw) throw failure(i);
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new ProviderError("Réponse illisible du modèle de texte.", true, raw.slice(0, 200)); }
  const tin = i.usage?.total_input_tokens ?? 0, tout = i.usage?.total_output_tokens ?? 0;
  return { value, usage: { provider: "google", model: env.models.text, operation: o.operation, units: tin + tout, unit: "tokens", costUsd: (tin * RATES.llm.inPerM + tout * RATES.llm.outPerM) / 1e6 } };
}

export async function generateImage(r: ImageRequest): Promise<Result<Media>> {
  const i = await create({
    model: env.models.image, store: false, input: [text(r.prompt), ...r.refs.map(image)],
    response_format: { type: "image", mime_type: "image/jpeg", aspect_ratio: r.aspect, image_size: r.size },
  });
  return { value: await media(i, "image"), usage: { provider: "google", model: env.models.image, operation: "image", units: 1, unit: "image", costUsd: RATES.image[r.size] + r.refs.length * 0.001 } };
}

export async function speak(r: SpeechRequest): Promise<Result<Speech>> {
  const i = await create({
    model: env.models.tts, store: false, input: `${r.direction}\n\n"${r.text}"`,
    response_format: { type: "audio", mime_type: "audio/wav" },
    generation_config: { speech_config: [{ voice: r.voiceId, language: r.language }] },
  });
  return { value: { audio: await media(i, "audio"), words: null }, usage: { provider: "google", model: env.models.tts, operation: "voix", units: r.text.length, unit: "caractères", costUsd: (r.text.length / 1000) * RATES.googleTts.per1kChars } };
}

export async function submitClip(r: ClipRequest): Promise<VideoTask> {
  const i = await create({
    model: env.models.video, background: true, store: true, input: [text(r.prompt), image(r.image)],
    response_format: { type: "video", aspect_ratio: r.format === "16:9" ? "16:9" : "9:16", duration: `${r.seconds}s`, resolution: r.resolution, delivery: "uri" },
    generation_config: { video_config: { task: "image_to_video" } },
  });
  return { provider: "google", id: i.id, model: env.models.video, usage: { provider: "google", model: env.models.video, operation: "vidéo", units: r.seconds, unit: "s", costUsd: r.seconds * RATES.omni.perSecond[r.resolution] } };
}

export async function pollClip(t: VideoTask): Promise<VideoPoll> {
  const i = await json<Interaction>(NAME, `${BASE}/interactions/${encodeURIComponent(t.id)}`, { headers: headers() });
  if (i.status === "in_progress" || i.status === "queued") return { state: "running" };
  if (i.status !== "completed") throw failure(i);
  return { state: "done", video: (await media(i, "video")).bytes };
}

/** Voix préconfigurées de Gemini. */
export const VOICES = ([
  ["Kore", "femme", "ferme"], ["Leda", "femme", "juvénile"], ["Aoede", "femme", "légère"], ["Zephyr", "femme", "vive"], ["Sulafat", "femme", "chaleureuse"],
  ["Callirrhoe", "femme", "décontractée"], ["Despina", "femme", "douce"], ["Vindemiatrix", "femme", "posée"], ["Gacrux", "femme", "mature"],
  ["Puck", "homme", "enjouée"], ["Charon", "homme", "informative"], ["Orus", "homme", "ferme"], ["Achird", "homme", "amicale"], ["Algieba", "homme", "suave"],
  ["Umbriel", "homme", "décontractée"], ["Sadaltager", "homme", "experte"], ["Zubenelgenubi", "homme", "spontanée"], ["Algenib", "homme", "grave"],
] as const).map(([id, gender, tone]) => ({ provider: "google" as const, id, name: id, gender, description: tone, previewUrl: null }));
