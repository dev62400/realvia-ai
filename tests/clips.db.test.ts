// Clips importés : montage complet sans aucun appel fournisseur ni crédit.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { admin, getMedia, ok, putMedia } from "@/core/db";
import { ffmpeg, probe } from "@/core/media/ffmpeg";
import { launch, loadProject } from "@/core/pipeline";
import { settingsSchema } from "@/core/schemas";
import type { Project, Scene } from "@/core/types";
import type { Job } from "../worker/handlers";
import { run } from "../worker/run";
import { credits, fakeProviders, newUser } from "./fakes";

const dir = mkdtempSync(join(tmpdir(), "clips-"));
const make = (name: string, args: string[]) => { execFileSync("ffmpeg", ["-v", "error", "-y", ...args, join(dir, name)]); return readFileSync(join(dir, name)); };
const src = (size: string, d: number) => ["-f", "lavfi", "-i", `testsrc2=s=${size}:d=${d}:r=25`, "-f", "lavfi", "-i", `sine=300:d=${d}`, "-shortest", "-pix_fmt", "yuv420p"];
let u: Awaited<ReturnType<typeof newUser>>, fake: ReturnType<typeof fakeProviders>;
beforeAll(async () => { vi.spyOn(console, "log").mockImplementation(() => {}); fake = fakeProviders(); u = await newUser(); });
afterAll(async () => { fake.restore(); await u.drop(); });

async function drain() {
  for (let n = 0; n < 20; n++) {
    const jobs = ok(await admin().from("jobs").select("*").eq("workspace_id", u.ws).eq("status", "queued")) as Job[];
    if (!jobs.length) return;
    for (const j of jobs) { await admin().from("jobs").update({ status: "running", attempts: j.attempts + 1 }).eq("id", j.id); await run({ ...j, attempts: j.attempts + 1 }); }
  }
}
async function clips(files: { bytes: Buffer; ext?: string; line?: string; kind?: string }[], settings = {}, voice = { provider: "sandbox", id: "clips", name: "x" }) {
  const p = ok(await admin().from("projects").insert({
    workspace_id: u.ws, title: "Clips", engine: "clips", ai_content: false, voice, settings: settingsSchema.parse({ price: "29 €", ...settings }),
    brief: { style: "ugc", tone: "naturel", language: "fr", duration: 15, format: "9:16", resolution: "720p", environment: "clips", environmentPrompt: "" },
  }).select("*").single()) as Project;
  const rows = ok(await admin().from("scenes").insert(await Promise.all(files.map(async (f, i) => ({
    project_id: p.id, workspace_id: u.ws, position: i, kind: f.kind ?? "talking", line: f.line ?? "", target_seconds: 5,
    source_path: await putMedia(`${u.ws}/uploads/${crypto.randomUUID()}.${f.ext ?? "mp4"}`, f.bytes, "video/mp4"),
  })))).select("*")) as Scene[];
  expect(await launch(p, rows, "animate")).toBeNull();
  await drain();
  return { ...(await loadProject(p.id)), rows };
}
const save = async (path: string, name: string) => { writeFileSync(join(dir, name), await getMedia(path)); return join(dir, name); };

it("monte des clips de formats différents, sans crédit, sans IA et sans mention IA", async () => {
  const before = await credits(u.ws);
  const { project, scenes, rows } = await clips([
    { bytes: make("paysage.mp4", src("640x360", 3)), line: "Regardez ce coffret de près." },
    { bytes: make("vertical.webm", [...src("360x640", 2), "-c:v", "libvpx", "-c:a", "libopus"]), ext: "webm", kind: "broll", line: "Muet mais sous-titré." },
    { bytes: make("sansson.mov", ["-f", "lavfi", "-i", "testsrc2=s=400x400:d=2:r=30", "-pix_fmt", "yuv420p"]), ext: "mov" },
  ], { clipFit: "entier" });
  expect(project).toMatchObject({ status: "ready", error: null, ai_content: false });
  expect(scenes.map((s) => s.words!.map((w) => w.t).join(" "))).toEqual(["Regardez ce coffret de près.", "Muet mais sous-titré.", ""]);
  const out = await probe(await save(project.output_path!, "out.mp4"));
  expect(out).toMatchObject({ width: 720, height: 1280, hasAudio: true });
  expect(out.duration).toBeGreaterThan(6.7); expect(out.duration).toBeLessThan(7.3);
  expect(out.tags.ai_generated).toBeUndefined();
  // Le deuxième clip est coupé : silence entre 3,2 s et 4,8 s.
  const { err } = await ffmpeg(["-ss", "3.2", "-t", "1.5", "-i", join(dir, "out.mp4"), "-af", "volumedetect", "-vn", "-f", "null", "-"]);
  expect(Number(/max_volume: (-?[\d.]+)/.exec(err)![1])).toBeLessThan(-60);
  expect(await credits(u.ws)).toBe(before);
  expect(fake.calls).toHaveLength(0);
  await expect(getMedia(rows[0]!.source_path!)).rejects.toThrow(); // original supprimé après conversion

  // Corriger un texte ne reconvertit pas le clip, et garde la coupe.
  await admin().from("scenes").update({ line: "Nouveau texte.", trim_start: 0.5 }).eq("id", scenes[0]!.id);
  await launch(project, [{ ...scenes[0]!, line: "Nouveau texte." }], "animate"); await drain();
  const again = await loadProject(project.id);
  expect(again.project).toMatchObject({ status: "ready", error: null });
  expect(again.scenes[0]).toMatchObject({ clip_path: scenes[0]!.clip_path, trim_start: 0.5 });
  expect(again.scenes[0]!.words!.map((w) => w.t)).toEqual(["Nouveau", "texte."]);
}, 90_000);

it("convertit une vidéo HDR d'iPhone et rétablit la mention IA quand le fichier la déclare", async () => {
  const hdr = make("hdr.mov", ["-f", "lavfi", "-i", "testsrc2=s=1280x720:d=1.5:r=30", "-pix_fmt", "yuv420p10le", "-c:v", "libx265", "-x265-params", "log-level=error:colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc", "-tag:v", "hvc1", "-color_primaries", "bt2020", "-color_trc", "arib-std-b67", "-colorspace", "bt2020nc"]);
  expect((await probe(join(dir, "hdr.mov"), true)).transfer).toBe("arib-std-b67");
  const ai = make("ia.mp4", [...src("360x640", 1.5), "-movflags", "use_metadata_tags", "-metadata", "ai_generated=true"]);
  const { project, scenes } = await clips([{ bytes: hdr, ext: "mov" }, { bytes: ai }]);
  expect(project).toMatchObject({ status: "ready", ai_content: true });
  expect((await probe(await save(scenes[0]!.clip_path!, "sdr.mp4"))).transfer).not.toBe("arib-std-b67");
  expect((await probe(await save(project.output_path!, "ia-out.mp4"))).tags.ai_generated).toBe("true");
}, 90_000);

it("transforme les photos d'un produit en scènes animées, plus longues quand le texte est long", async () => {
  const jpg = make("photo.jpg", ["-f", "lavfi", "-i", "testsrc2=s=800x800", "-frames:v", "1"]), png = make("large.png", ["-f", "lavfi", "-i", "testsrc2=s=1200x500", "-frames:v", "1"]);
  const { project, scenes, rows } = await clips([{ bytes: jpg, ext: "jpg", kind: "broll", line: "Coffret parfum" }, { bytes: png, ext: "png", kind: "broll", line: "Un texte nettement plus long, qui demande davantage de temps pour être lu en entier." }]);
  expect(project).toMatchObject({ status: "ready", error: null, ai_content: false });
  expect(Number(scenes[0]!.clip_duration)).toBeCloseTo(3, 1); expect(Number(scenes[1]!.clip_duration)).toBeCloseTo(7, 1);
  expect(await probe(await save(project.output_path!, "photos.mp4"))).toMatchObject({ width: 720, height: 1280, hasAudio: true });
  // La photo d'origine reste disponible : changer le texte refait la scène à la bonne durée.
  await expect(getMedia(rows[0]!.source_path!)).resolves.toBeTruthy();
  const line = "Un nouveau texte, assez long pour rester cinq secondes à l'écran.";
  await admin().from("scenes").update({ line }).eq("id", scenes[0]!.id);
  await launch(project, [{ ...scenes[0]!, line }], "animate"); await drain();
  expect(Number((await loadProject(project.id)).scenes[0]!.clip_duration)).toBeGreaterThan(5);
}, 90_000);

it.skipIf(!existsSync("vendor/voix/voice.bin"))("ajoute une voix off gratuite aux photos et aux clips muets, et la signale", async () => {
  const { project, scenes } = await clips([
    { bytes: make("p.jpg", ["-f", "lavfi", "-i", "testsrc2=s=800x800", "-frames:v", "1"]), ext: "jpg", kind: "broll", line: "Vous cherchez une idée cadeau à 29,90 € ?" },
    { bytes: make("court.mp4", src("360x640", 1.5)), kind: "broll", line: "Ce coffret réunit un parfum, un spray de poche et un lait pour le corps." },
    { bytes: make("parle.mp4", src("360x640", 2)), kind: "talking", line: "Son d'origine." },
  ], {}, { provider: "libre", id: "f1", name: "Emma" });
  expect(project).toMatchObject({ status: "ready", error: null, ai_content: false });
  expect(scenes.map((s) => !!s.audio_path)).toEqual([true, true, false]);
  expect(scenes[0]!.words!.map((w) => w.t).join(" ")).toContain("29,90 €"); // les sous-titres gardent le texte d'origine
  const out = await probe(await save(project.output_path!, "voix.mp4"));
  expect(out.tags).toMatchObject({ ai_voice: "true" }); expect(out.tags.ai_generated).toBeUndefined();
  // Le clip de 1,5 s est prolongé pour laisser finir la phrase.
  expect(out.duration).toBeGreaterThan(3 + 3.5 + 2);
  expect(fake.calls).toHaveLength(0);
}, 90_000);

it("refuse une liste de lecture déguisée, un clip trop long et un fichier illisible", async () => {
  writeFileSync(join(dir, "secret.mp4"), make("s.mp4", src("360x640", 2)));
  const trap = Buffer.from(`ffconcat version 1.0\nfile '${join(dir, "secret.mp4")}'\n`), hls = Buffer.from(`#EXTM3U\n#EXT-X-TARGETDURATION:2\n#EXTINF:2,\nfile://${join(dir, "secret.mp4")}\n#EXT-X-ENDLIST\n`);
  const long = make("long.mp4", ["-f", "lavfi", "-i", "color=s=64x64:d=70:r=2", "-pix_fmt", "yuv420p"]);
  const { project, scenes } = await clips([{ bytes: trap }, { bytes: hls }, { bytes: long }, { bytes: Buffer.from("rien") }]);
  expect(project.status).toBe("failed");
  expect(scenes.map((s) => s.error)).toEqual([expect.stringContaining("illisible"), expect.stringContaining("illisible"), expect.stringContaining("60 secondes"), expect.stringContaining("illisible")]);
}, 90_000);
