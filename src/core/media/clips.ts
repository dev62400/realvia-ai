import { frameSize, type Format, type Resolution } from "../catalog";
import { ffmpeg, probe } from "./ffmpeg";

export const MAX_CLIP_SECONDS = 60;
export class ClipError extends Error {}

/** Un fichier produit par une IA le déclare souvent dans ses métadonnées (Realvia, ou norme C2PA/IPTC). */
export const declaresAi = (bytes: Buffer, tags: Record<string, string>) =>
  tags.ai_generated === "true" || bytes.includes("trainedAlgorithmicMedia") || bytes.includes("compositeWithTrainedAlgorithmicMedia");

/**
 * Convertit un clip importé en fichier léger et homogène : orientation appliquée, cadence fixe,
 * couleurs HDR ramenées en SDR (les iPhone filment en HDR par défaut), sans métadonnées de position.
 */
export async function normaliseClip(input: string, output: string, format: Format, resolution: Resolution): Promise<void> {
  const p = await probe(input, true).catch(() => null);
  if (!p?.hasVideo || !(p.duration > 0)) throw new ClipError("Ce clip est illisible. Utilisez un fichier MP4, MOV ou WebM.");
  if (p.duration < 0.8) throw new ClipError("Ce clip est trop court : 1 seconde au minimum.");
  if (p.duration > MAX_CLIP_SECONDS + 0.5) throw new ClipError(`Ce clip dure plus de ${MAX_CLIP_SECONDS} secondes. Raccourcissez-le avant de l'importer.`);
  const { w, h } = frameSize(format, resolution);
  const k = `min(1,max(${w}/iw,${h}/ih))`;
  const hdr = ["arib-std-b67", "smpte2084"].includes(p.transfer)
    ? "zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv," : "";
  await ffmpeg(["-i", input, "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1",
    "-vf", `scale=w='2*round(iw*${k}/2)':h='2*round(ih*${k}/2)':flags=lanczos,${hdr}setsar=1,fps=30,format=yuv420p`,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", output], 600_000);
}
