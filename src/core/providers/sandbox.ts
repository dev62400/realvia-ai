// Bac à sable : médias factices produits localement par FFmpeg et sharp, tamponnés « BAC À SABLE ».
// Il sert à tester toute la chaîne (file, montage, sous-titres, facturation) sans dépenser. Il ne simule aucune qualité d'image.
import sharp from "sharp";
import { ffmpeg, withTemp } from "../media/ffmpeg";
import { frameSize } from "../catalog";
import type { ClipRequest, ImageRequest, Media, Result, Speech, SpeechRequest, Usage, VideoPoll, VideoTask } from "./types";

const usage = (operation: string, units: number, unit: string): Usage => ({ provider: "sandbox", model: "sandbox", operation, units, unit, costUsd: 0 });
const esc = (s: string) => s.replace(/[<>&"']/g, " ");

export async function generateImage(r: ImageRequest & { label?: string }): Promise<Result<Media>> {
  const [a, b] = r.aspect.split(":").map(Number) as [number, number];
  const w = a >= b ? 1280 : Math.round((1280 * a) / b), h = a >= b ? Math.round((1280 * b) / a) : 1280;
  const hue = [...r.prompt].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="hsl(${hue},30%,34%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360},34%,14%)"/></linearGradient></defs>
  <rect width="100%" height="100%" fill="url(#g)"/><circle cx="${w / 2}" cy="${h * 0.36}" r="${Math.min(w, h) * 0.17}" fill="hsl(${hue},22%,62%)"/><path d="M${w * 0.18} ${h} Q${w * 0.2} ${h * 0.58} ${w / 2} ${h * 0.57} T${w * 0.82} ${h}Z" fill="hsl(${hue},24%,50%)"/>
  <text x="50%" y="${h * 0.09}" fill="#fff" font-family="Inter,sans-serif" font-weight="700" font-size="${w * 0.045}" text-anchor="middle">BAC À SABLE</text>
  <text x="50%" y="${h * 0.125}" fill="#ffffffaa" font-family="Inter,sans-serif" font-size="${w * 0.026}" text-anchor="middle">${esc((r.label ?? "image factice").slice(0, 60))}</text></svg>`;
  let img = sharp(Buffer.from(svg));
  const product = r.label?.startsWith("scène") ? r.refs.at(-1) : undefined;
  if (product) {
    const side = Math.round(Math.min(w, h) * 0.36);
    const thumb = await sharp(product.bytes).resize(side, side, { fit: "inside" }).toBuffer({ resolveWithObject: true });
    img = img.composite([{ input: thumb.data, left: Math.round((w - thumb.info.width) / 2), top: Math.round(h * 0.55) }]);
  }
  return { value: { bytes: await img.jpeg({ quality: 88 }).toBuffer(), mime: "image/jpeg" }, usage: usage("image", 1, "image") };
}

/** Une impulsion par mot : permet de vérifier à l'oreille et à l'œil le calage des sous-titres. */
export async function speak(r: SpeechRequest): Promise<Result<Speech>> {
  let t = 0.15;
  const words = r.text.split(/\s+/).filter(Boolean).map((w) => {
    const d = Math.max(0.16, w.length * 0.062);
    const word = { t: w, s: t, e: t + d };
    t += d + (/[.!?,:]$/.test(w) ? 0.28 : 0.05);
    return word;
  });
  const total = t + 0.2;
  const gate = words.map((w) => `between(t,${w.s.toFixed(3)},${(w.e - 0.03).toFixed(3)})`).join("+") || "0";
  return withTemp(async (dir) => {
    const { readFile } = await import("node:fs/promises");
    await ffmpeg(["-f", "lavfi", "-i", `aevalsrc='0.18*sin(2*PI*190*t)*(${gate})':s=44100:d=${total.toFixed(2)}`, "-c:a", "pcm_s16le", `${dir}/v.wav`]);
    return { value: { audio: { bytes: await readFile(`${dir}/v.wav`), mime: "audio/wav" }, words }, usage: usage("voix", r.text.length, "caractères") };
  });
}

export async function submitClip(r: ClipRequest): Promise<VideoTask> {
  return { provider: "sandbox", id: crypto.randomUUID(), model: "sandbox", usage: usage("vidéo", r.seconds, "s"), meta: { seconds: String(r.seconds), format: r.format, image: r.image.bytes.toString("base64") } };
}

export async function pollClip(t: VideoTask): Promise<VideoPoll> {
  const { w, h } = frameSize(t.meta!.format as ClipRequest["format"], "720p");
  const sec = Number(t.meta!.seconds);
  return withTemp(async (dir) => {
    const { readFile, writeFile } = await import("node:fs/promises");
    await writeFile(`${dir}/i.jpg`, Buffer.from(t.meta!.image!, "base64"));
    await ffmpeg(["-loop", "1", "-framerate", "30", "-t", String(sec), "-i", `${dir}/i.jpg`, "-vf",
      `scale=${w * 1.12}:${h * 1.12}:force_original_aspect_ratio=increase,crop=${w}:${h}:x='(iw-ow)/2+14*sin(t*1.3)':y='(ih-oh)/2+10*sin(t*1.9)',format=yuv420p`,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", `${dir}/o.mp4`]);
    return { state: "done", video: await readFile(`${dir}/o.mp4`) };
  });
}

export const VOICES = [
  { provider: "sandbox" as const, id: "impulsions-1", name: "Voix factice A", gender: "femme", description: "bip par mot, pour les tests", previewUrl: null },
  { provider: "sandbox" as const, id: "impulsions-2", name: "Voix factice B", gender: "homme", description: "bip par mot, pour les tests", previewUrl: null },
];
