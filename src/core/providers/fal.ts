// fal.ai : OmniHuman (visage animé par la voix), Kling (plans produit), Nano Banana (images de secours).
// Contrat vérifié sur @fal-ai/client 1.11 (types officiels des endpoints et file d'attente).
import { env } from "../env";
import { RATES } from "../pricing";
import { dataUri, download, json } from "./http";
import { ProviderError, type ClipRequest, type ImageRequest, type Media, type Result, type Usage, type VideoPoll, type VideoTask } from "./types";

const NAME = "fal.ai";
const FILES = /(^|\.)(fal\.media|fal\.ai|fal\.run|googleapis\.com)$/;
const headers = () => ({ authorization: `Key ${env.fal ?? ""}` });
type Submitted = { request_id: string; status_url: string; response_url: string };

const onQueue = (url: string) => {
  if (new URL(url).hostname !== "queue.fal.run" || !url.startsWith("https://")) throw new ProviderError("fal.ai a renvoyé une adresse inattendue.", false, url);
  return url;
};

async function submit(model: string, input: unknown, usage: Usage): Promise<VideoTask> {
  const s = await json<Submitted>(NAME, `https://queue.fal.run/${model}`, { headers: headers(), body: input });
  return { provider: "fal", id: s.request_id, model, usage, meta: { status: onQueue(s.status_url), response: onQueue(s.response_url) } };
}

async function result(t: VideoTask): Promise<any | null> {
  const s = await json<{ status: string; error?: string }>(NAME, t.meta!.status!, { headers: headers() });
  if (s.status !== "COMPLETED") return null;
  if (s.error) throw new ProviderError("La génération a échoué chez fal.ai.", !/polic|safety|content/i.test(s.error), s.error);
  return json(NAME, t.meta!.response!, { headers: headers() });
}

export async function pollClip(t: VideoTask): Promise<VideoPoll> {
  const r = await result(t);
  if (!r) return { state: "running" };
  if (!r.video?.url) throw new ProviderError("fal.ai n'a pas renvoyé de vidéo.", true);
  return { state: "done", video: await download(NAME, r.video.url, FILES) };
}

/** Visage et gestes pilotés par l'audio : la voix verrouillée du personnage reste la référence. */
export const submitTalking = (r: { prompt: string; image: Media; audio: Media; seconds: number }) =>
  submit(env.models.avatar, { image_url: dataUri(r.image), audio_url: dataUri(r.audio), prompt: r.prompt }, {
    provider: "fal", model: env.models.avatar, operation: "vidéo parlée", units: r.seconds, unit: "s", costUsd: r.seconds * RATES.omnihuman.perSecond,
  });

/** L'audio natif de Kling ne parle que chinois et anglais : on le coupe, la voix off vient de la synthèse vocale. */
export const submitKling = (r: ClipRequest) =>
  submit(env.models.kling, {
    prompt: r.prompt, start_image_url: dataUri(r.image), duration: String(r.seconds), generate_audio: false,
    negative_prompt: "blur, distortion, extra fingers, deformed hands, warped label, changed logo, unreadable text, plastic skin",
  }, { provider: "fal", model: env.models.kling, operation: "vidéo", units: r.seconds, unit: "s", costUsd: r.seconds * RATES.kling.perSecond });

export async function generateImage(r: ImageRequest): Promise<Result<Media>> {
  const model = r.refs.length ? "google/nano-banana-2.1/edit" : "google/nano-banana-2.1";
  const usage: Usage = { provider: "fal", model, operation: "image", units: 1, unit: "image", costUsd: RATES.image[r.size] * 1.2 };
  const task = await submit(model, { prompt: r.prompt, aspect_ratio: r.aspect, resolution: r.size, output_format: "jpeg", num_images: 1, ...(r.refs.length ? { image_urls: r.refs.map(dataUri) } : {}) }, usage);
  for (let n = 0; n < 90; n++) {
    await new Promise((ok) => setTimeout(ok, 2000));
    const out = await result(task);
    if (!out) continue;
    const url = out.images?.[0]?.url;
    if (!url) throw new ProviderError("fal.ai n'a pas renvoyé d'image.", true);
    return { value: { bytes: await download(NAME, url, FILES), mime: "image/jpeg" }, usage };
  }
  throw new ProviderError("fal.ai met trop de temps à répondre.", true);
}
