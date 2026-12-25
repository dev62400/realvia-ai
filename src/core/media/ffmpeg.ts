import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Vercel n'a pas ffmpeg : deux binaires y sont installés et joints à `/api/worker` (vercel.json, next.config.ts).
const BIN: Record<string, string> = process.env.VERCEL ? { ffmpeg: "ffmpeg-static/ffmpeg", ffprobe: "@ffprobe-installer/linux-x64/ffprobe" } : {};
const locate = (name: string) => (BIN[name] ? join(/* turbopackIgnore: true */ process.cwd(), "node_modules", BIN[name]) : name);
/** Police des sous-titres, livrée avec le projet pour un rendu identique partout. */
export const FONTS = join(/* turbopackIgnore: true */ process.cwd(), "assets/fonts");

function run(bin: string, args: string[], timeoutMs: number): Promise<{ out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(locate(bin), args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "", err = "";
    const timer = setTimeout(() => p.kill("SIGKILL"), timeoutMs);
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err = (err + d).slice(-200_000)));
    p.on("error", reject);
    p.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ out, err });
      else reject(new Error(`${bin} a échoué (${code ?? "délai dépassé"}) : ${err.split("\n").slice(-6).join(" ").slice(0, 700)}`));
    });
  });
}

/** Petit serveur : FFMPEG_THREADS=1 réduit nettement la mémoire utilisée, au prix d'un montage plus lent. */
export const smallServer = () => Number(process.env.FFMPEG_THREADS) || 0;
/** Montage plus rapide, fichier un peu plus lourd : petit serveur, ou durée limitée par l'hébergeur. */
export const hurry = () => smallServer() > 0 || !!process.env.VERCEL;
export const ffmpeg = (args: string[], timeoutMs = 900_000) => {
  const n = smallServer();
  const limits = n ? ["-threads", String(n), "-filter_threads", String(n), "-filter_complex_threads", String(n)] : [];
  return run("ffmpeg", ["-hide_banner", "-nostdin", "-y", ...limits, ...args.slice(0, -1), ...(n ? ["-threads", String(n)] : []), args.at(-1)!], n ? timeoutMs * 4 : timeoutMs);
};

type Probe = { duration: number; width: number; height: number; hasAudio: boolean; hasVideo: boolean; transfer: string; tags: Record<string, string> };
/** Formats admis pour un fichier importé. Une liste de lecture déguisée en MP4 pourrait sinon faire lire d'autres fichiers à ffmpeg. */
const SAFE = "mov,mp4,m4a,matroska,webm,mp3,wav,ogg";

export async function probe(file: string, untrusted = false): Promise<Probe> {
  const { out } = await run("ffprobe", [...(untrusted ? ["-protocol_whitelist", "file", "-format_whitelist", SAFE] : []), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", file], 120_000);
  const j = JSON.parse(out) as { format?: { duration?: string; tags?: Record<string, string> }; streams?: { codec_type: string; width?: number; height?: number; color_transfer?: string }[] };
  const v = j.streams?.find((s) => s.codec_type === "video");
  return { duration: Number(j.format?.duration ?? 0), width: v?.width ?? 0, height: v?.height ?? 0, hasVideo: !!v, hasAudio: !!j.streams?.some((s) => s.codec_type === "audio"), transfer: v?.color_transfer ?? "", tags: j.format?.tags ?? {} };
}

/** Début et fin de la parole, pour caler les sous-titres quand le moteur ne fournit pas de minutage. */
export async function speechSpan(file: string, duration: number): Promise<{ start: number; end: number }> {
  const { err } = await ffmpeg(["-i", file, "-vn", "-af", "silencedetect=noise=-34dB:d=0.25", "-f", "null", "-"], 60_000);
  const starts = [...err.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...err.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const start = starts[0] !== undefined && starts[0] <= 0.05 && ends[0] !== undefined && ends[0] < duration * 0.6 ? ends[0] : 0;
  const last = starts.at(-1);
  const trailing = last !== undefined && last > start + 0.4 && (ends.length < starts.length || (ends.at(-1) ?? 0) >= duration - 0.05);
  return { start, end: trailing ? last : duration };
}

export async function withTemp<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "realvia-"));
  try { return await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}
