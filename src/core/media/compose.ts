import { writeFile } from "node:fs/promises";
import { frameSize, type Format, type Resolution } from "../catalog";
import type { Settings, Word } from "../schemas";
import { buildAss, type Disclosure } from "./captions";
import { ffmpeg, FONTS, hurry, probe } from "./ffmpeg";

export type Segment = { clip: string; voice: string | null; words: Word[]; trimStart: number; trimEnd: number; mute?: boolean; own?: boolean };
const FPS = 30;

/** Durée utile d'une scène : la voix commande, l'image suit. */
export function segmentLength(clip: number, voice: number | null, trimStart: number, trimEnd: number): number {
  const natural = voice === null ? clip : Math.min(clip, voice + 0.25);
  return Math.max(0.5, natural - trimStart - trimEnd);
}

export async function compose(o: {
  dir: string; segments: Segment[]; format: Format; resolution: Resolution; settings: Settings; language: string;
  logo: string | null; music: string | null; watermark: boolean; disclose: Disclosure;
}): Promise<{ file: string; poster: string; duration: number }> {
  const { w, h } = frameSize(o.format, o.resolution);
  const parts: { file: string; duration: number }[] = [];
  const words: Word[] = [];
  let clock = 0;

  for (const [n, s] of o.segments.entries()) {
    const clip = await probe(s.clip);
    const voice = s.voice ? (await probe(s.voice)).duration : null;
    // Durée arrondie à l'image : sans cela, son et image dérivent d'une scène à l'autre.
    // Voix off sur une image réelle : on garde toute l'image, et on la prolonge si la voix est plus longue.
    const over = !!s.own && voice !== null, lead = over ? 0 : s.trimStart;
    const natural = over ? Math.max(0.5, clip.duration - s.trimStart - s.trimEnd, voice! + 0.35) : segmentLength(clip.duration, voice, s.trimStart, s.trimEnd);
    const len = Math.round(natural * FPS) / FPS, hold = over ? Math.max(2, Math.ceil(len - (clip.duration - s.trimStart)) + 1) : 2;
    const args = ["-ss", String(s.trimStart), "-i", s.clip];
    if (s.voice) args.push("-ss", String(lead), "-i", s.voice);
    else if (!clip.hasAudio || s.mute) args.push("-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo");
    const audio = s.voice || !clip.hasAudio || s.mute ? "1:a" : "0:a";
    const file = `${o.dir}/seg${n}.mkv`;
    const cover = `scale=${w}:${h}:force_original_aspect_ratio=increase:flags=lanczos,crop=${w}:${h}`;
    const frame = s.own && o.settings.clipFit === "entier"
      ? `[0:v]split[fond][net];[fond]${cover},scale=${w >> 3 << 1}:-2,boxblur=12:2,eq=brightness=-0.12,scale=${w}:${h}[flou];[net]scale=${w}:${h}:force_original_aspect_ratio=decrease:flags=lanczos[entier];[flou][entier]overlay=(W-w)/2:(H-h)/2`
      : `[0:v]${cover}`;
    await ffmpeg([...args, "-filter_complex",
      `${frame},setsar=1,fps=${FPS},tpad=stop_mode=clone:stop_duration=${hold},format=yuv420p[v];` +
      `[${audio}]aresample=48000,aformat=channel_layouts=stereo,apad,afade=t=in:d=0.015,afade=t=out:st=${Math.max(0, len - 0.03)}:d=0.03[a]`,
      "-map", "[v]", "-map", "[a]", "-t", String(len), "-c:v", "libx264", "-preset", hurry() ? "ultrafast" : "veryfast", "-crf", "15", "-c:a", "pcm_s16le", file]);
    const first = words.length;
    for (const x of s.words) {
      const a = x.s - lead, b = Math.min(x.e - lead, len);
      if (b > 0 && a < len) words.push({ t: x.t, s: clock + Math.max(0, a), e: clock + b });
    }
    parts.push({ file, duration: len });
    clock += len;
    if (words.length > first) words.at(-1)!.z = clock;
  }

  await writeFile(`${o.dir}/list.txt`, parts.map((p) => `file '${p.file}'`).join("\n"));
  const lastSceneStart = clock - parts.at(-1)!.duration;
  await writeFile(`${o.dir}/o.ass`, buildAss({ w, h, words, duration: clock, lastSceneStart, settings: o.settings, language: o.language, watermark: o.watermark, disclose: o.disclose }));

  const inputs = ["-f", "concat", "-safe", "0", "-i", `${o.dir}/list.txt`];
  const graph: string[] = [];
  let next = 1, v = "0:v";
  if (o.logo) {
    inputs.push("-i", o.logo);
    const m = Math.round(Math.min(w, h) * 0.037), lw = Math.round(Math.min(w, h) * 0.17);
    // Le logo se place à l'opposé de la mention IA pour ne jamais la recouvrir.
    const x = o.settings.disclosurePosition === "haut-droite" ? `${m}` : `W-w-${m}`;
    graph.push(`[${next}:v]scale=${lw}:${Math.round(lw * 0.6)}:force_original_aspect_ratio=decrease,format=rgba[logo]`, `[${v}][logo]overlay=${x}:${m}[vl]`);
    v = "vl"; next++;
  }
  graph.push(`[${v}]ass=${o.dir}/o.ass:fontsdir=${FONTS}[vout]`);
  if (o.music) {
    inputs.push("-stream_loop", "-1", "-i", o.music);
    graph.push(
      `[0:a]asplit[voice][key]`,
      `[${next}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${o.settings.musicVolume},afade=t=in:d=0.4,afade=t=out:st=${Math.max(0, clock - 0.8)}:d=0.8[bed]`,
      `[bed][key]sidechaincompress=threshold=0.03:ratio=6:attack=15:release=350[duck]`,
      `[voice][duck]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]`);
  } else graph.push(`[0:a]loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000[aout]`);

  const file = `${o.dir}/final.mp4`, poster = `${o.dir}/poster.jpg`;
  await ffmpeg([...inputs, "-filter_complex", graph.join(";"), "-map", "[vout]", "-map", "[aout]", "-t", clock.toFixed(3),
    "-c:v", "libx264", "-preset", hurry() ? "veryfast" : "medium", "-crf", "18", "-profile:v", "high", "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart+use_metadata_tags",
    ...(o.disclose === "video" ? ["-metadata", "comment=AI-generated content (Realvia AI)", "-metadata", "ai_generated=true"] : o.disclose === "voix" ? ["-metadata", "comment=AI-generated voice (Realvia AI)", "-metadata", "ai_voice=true"] : []), file]);
  await ffmpeg(["-ss", String(Math.min(0.6, clock / 3)), "-i", file, "-frames:v", "1", "-vf", "scale=540:-2", "-q:v", "4", poster]);
  return { file, poster, duration: (await probe(file)).duration };
}
