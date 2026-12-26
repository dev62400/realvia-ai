// La chaîne complète avec les vrais adaptateurs, face à des réponses au format officiel : images, voix, vidéo, montage, remboursement.
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { admin, getMedia, ok, putMedia } from "@/core/db";
import { probe } from "@/core/media/ffmpeg";
import { launch, loadProject } from "@/core/pipeline";
import type { Engine } from "@/core/pricing";
import { settingsSchema } from "@/core/schemas";
import type { Project, Scene } from "@/core/types";
import type { Job } from "../worker/handlers";
import { run } from "../worker/run";
import { assets, credits, fakeProviders, googleFile, newUser, type Call } from "./fakes";

let u: Awaited<ReturnType<typeof newUser>>, fake: ReturnType<typeof fakeProviders> | null = null;
beforeAll(async () => { vi.spyOn(console, "log").mockImplementation(() => {}); u = await newUser(); await admin().from("workspaces").update({ credits: 5000 }).eq("id", u.ws); });
afterAll(async () => u.drop());
afterEach(() => { fake?.restore(); fake = null; });

/** Vide la file de cet espace, comme le ferait un worker, sans attendre les délais de relance. */
async function drain() {
  for (let n = 0; n < 40; n++) {
    const jobs = ok(await admin().from("jobs").select("*").eq("workspace_id", u.ws).eq("status", "queued")) as Job[];
    if (!jobs.length) return;
    await Promise.all(jobs.map(async (j) => { await admin().from("jobs").update({ status: "running", attempts: j.attempts + 1 }).eq("id", j.id); await run({ ...j, attempts: j.attempts + 1 }); }));
  }
  throw new Error("La file ne se vide pas.");
}
async function project(engine: Engine, format = "9:16", voice = { provider: "elevenlabs", id: "voix1", name: "V" }) {
  const image = await putMedia(`${u.ws}/uploads/${crypto.randomUUID()}.jpg`, assets.jpg, "image/jpeg");
  const product = ok(await admin().from("products").insert({ workspace_id: u.ws, name: "Flacon", images: [image], claims: ["Recharge en 10 minutes"], status: "ready" }).select("*").single()) as { id: string };
  const character = ok(await admin().from("characters").insert({ workspace_id: u.ws, name: "Léa", attributes: { gender: "femme", age: 29, personality: "chaleureux", accent: "", details: "" }, identity_prompt: "a 29-year-old woman, chestnut hair", voice: { provider: "elevenlabs", id: "voix1", name: "V" }, portrait_path: image, sheet_path: image, status: "ready" }).select("*").single()) as { id: string };
  const p = ok(await admin().from("projects").insert({
    workspace_id: u.ws, title: "Essai", product_id: product.id, character_id: character.id, engine, auto_animate: true, voice, settings: settingsSchema.parse({ price: "29 €" }),
    brief: { style: "ugc", tone: "naturel", language: "fr", duration: 10, format, resolution: "720p", environment: "salon", environmentPrompt: "" },
  }).select("*").single()) as Project;
  const rows = ok(await admin().from("scenes").insert((["talking", "broll"] as const).map((kind, i) => ({ project_id: p.id, workspace_id: u.ws, position: i, kind, line: i ? "Il se recharge en dix minutes." : "Vous manquez de place ?", action: "Elle montre le flacon", shot: "Plan buste", target_seconds: 4 }))).select("*")) as Scene[];
  return { p, rows };
}
async function finished(id: string, w: number, h: number) {
  const r = await loadProject(id);
  expect(r.project).toMatchObject({ status: "ready", error: null });
  const f = join(tmpdir(), `${id}.mp4`);
  writeFileSync(f, await getMedia(r.project.output_path!));
  expect(await probe(f)).toMatchObject({ width: w, height: h, hasAudio: true, hasVideo: true });
  return r;
}
const spent = async (id: string) => (ok(await admin().from("api_calls").select("provider, operation, cost_usd").eq("project_id", id)) as { provider: string; operation: string; cost_usd: number }[]);

it("voix verrouillée : ElevenLabs + OmniHuman + Omni jusqu'au MP4", async () => {
  fake = fakeProviders(googleFile);
  const { p, rows } = await project("studio");
  expect(await launch(p, rows, "keyframe")).toBeNull();
  await drain();
  const { scenes } = await finished(p.id, 720, 1280);
  expect(scenes[0]!.words!.map((w) => w.t).join(" ")).toBe("Vous manquez de place ?");

  const find = (f: (c: Call) => boolean) => fake!.calls.filter(f);
  const frames = find((c) => c.body?.response_format?.type === "image");
  expect(frames).toHaveLength(2);
  // Personnage et produit partent toujours en référence : c'est ce qui préserve le visage et l'emballage.
  expect(frames[0]!.body.input.filter((x: any) => x.type === "image")).toHaveLength(3);
  expect(frames[0]!.headers.get("x-goog-api-key")).toBe("test-google");
  const voices = find((c) => c.url.includes("/with-timestamps"));
  expect(voices.map((c) => c.body.text).sort()).toEqual(["Il se recharge en dix minutes.", "Vous manquez de place ?"]);
  expect(voices.every((c) => c.url.includes("/voix1/") && c.headers.get("xi-api-key") === "test-eleven")).toBe(true);
  const talk = find((c) => c.method === "POST" && c.url === "https://queue.fal.run/bytedance/omnihuman/v2");
  expect(talk).toHaveLength(1);
  expect(talk[0]!.headers.get("authorization")).toBe("Key test-fal");
  expect(talk[0]!.body).toMatchObject({ image_url: expect.stringMatching(/^data:image\/jpeg;base64,/), audio_url: expect.stringMatching(/^data:audio\/wav;base64,/) });
  expect((await spent(p.id)).reduce((n, x) => n + Number(x.cost_usd), 0)).toBeGreaterThan(0.5);
});

it("tout-en-un en 1:1 : une seule clé Google, recadrage au montage", async () => {
  fake = fakeProviders(googleFile);
  const { p, rows } = await project("natif", "1:1");
  await launch(p, rows, "keyframe");
  await drain();
  await finished(p.id, 720, 720);
  expect(new Set(fake.calls.map((c) => new URL(c.url).hostname))).toEqual(new Set(["generativelanguage.googleapis.com"]));
  const clip = fake.calls.find((c) => c.body?.response_format?.type === "video" && c.body.input[0].text.includes("Vous manquez de place ?"))!;
  expect(clip.body).toMatchObject({ background: true, response_format: { aspect_ratio: "9:16", resolution: "720p", duration: expect.stringMatching(/^\d+s$/) } });
});

it.skipIf(!existsSync("vendor/voix/voice.bin"))("images Nano Banana : seules les images sont payées, la voix et le mouvement sont gratuits", async () => {
  fake = fakeProviders(googleFile);
  const { p, rows } = await project("images", "9:16", { provider: "libre", id: "f1", name: "Emma" }), before = await credits(u.ws);
  expect(await launch(p, rows, "keyframe")).toBeNull();
  await drain();
  const { project: r, scenes } = await finished(p.id, 720, 1280);
  expect(scenes.every((s) => s.audio_path && s.clip_path)).toBe(true);
  expect(scenes[0]!.words!.map((w) => w.t).join(" ")).toBe("Vous manquez de place ?");
  expect(Number(r.output_duration)).toBeGreaterThan(4.5);
  // Un appel par image, avec le visage et le produit en référence, et aucun appel vidéo.
  const paid = fake.calls.filter((c) => c.body?.response_format);
  expect(paid.filter((c) => c.body.response_format.type === "image")).toHaveLength(2);
  expect(paid.filter((c) => ["video", "audio"].includes(c.body.response_format.type))).toHaveLength(0);
  expect(before - (await credits(u.ws))).toBe(6);
  const usd = (await spent(p.id)).reduce((n, x) => n + Number(x.cost_usd), 0);
  expect(usd).toBeGreaterThan(0.06); expect(usd).toBeLessThan(0.12);
}, 60_000);

it("contenu refusé : pas de relance, message clair, crédits rendus", async () => {
  fake = fakeProviders((c) => (c.body?.response_format?.type === "image" ? Response.json({ error: { message: "Blocked by safety policy" } }, { status: 400 }) : undefined));
  const { p, rows } = await project("studio"), before = await credits(u.ws);
  await launch(p, rows, "keyframe");
  expect(await credits(u.ws)).toBeLessThan(before);
  await drain();
  expect(await credits(u.ws)).toBe(before);
  expect(fake.calls.filter((c) => c.body?.response_format?.type === "image")).toHaveLength(2);
  expect((await loadProject(p.id)).project).toMatchObject({ status: "failed", error: expect.stringContaining("refusé") });
});

it("coupure pendant l'attente : la vidéo déjà payée est reprise, pas relancée", async () => {
  const seen = new Set<string>();
  // Le premier suivi de chaque moteur tombe en erreur 503.
  fake = fakeProviders((c) => { const poll = c.method === "GET" && /\/status$|\/interactions\//.test(c.url); if (poll && !seen.has(c.url)) { seen.add(c.url); return new Response("", { status: 503 }); } return googleFile(c); });
  const { p, rows } = await project("studio");
  await launch(p, rows, "keyframe");
  await drain();
  await finished(p.id, 720, 1280);
  expect(seen.size).toBe(2);
  expect(fake.calls.filter((c) => c.method === "POST" && c.url.includes("omnihuman"))).toHaveLength(1);
  expect(fake.calls.filter((c) => c.body?.response_format?.type === "video")).toHaveLength(1);
});
