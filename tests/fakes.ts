import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { admin } from "@/core/db";

const dir = mkdtempSync(join(tmpdir(), "realvia-"));
const make = (name: string, args: string[]) => { execFileSync("ffmpeg", ["-v", "error", "-y", ...args, join(dir, name)]); return readFileSync(join(dir, name)); };
export const assets = {
  jpg: make("i.jpg", ["-f", "lavfi", "-i", "color=0x556677:s=288x512", "-frames:v", "1"]),
  clip: make("c.mp4", ["-f", "lavfi", "-i", "testsrc=s=288x512:d=5:r=24", "-f", "lavfi", "-i", "sine=300:d=5", "-pix_fmt", "yuv420p", "-shortest"]),
  mp3: make("v.mp3", ["-f", "lavfi", "-i", "sine=300:d=3"]),
};
export type Call = { url: string; method: string; headers: Headers; body: any };

/** Remplace les API IA par des réponses au format officiel. Tout autre hôte externe fait échouer le test. */
export function fakeProviders(over: (c: Call) => Response | undefined = () => undefined) {
  const real = globalThis.fetch, calls: Call[] = [];
  const reply = (x: unknown) => Response.json(x);
  globalThis.fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) return real(input, init);
    const c: Call = { url, method: init?.method ?? "GET", headers: new Headers(init?.headers), body: typeof init?.body === "string" ? JSON.parse(init.body) : null };
    calls.push(c);
    const forced = over(c);
    if (forced) return forced;
    const h = new URL(url).hostname;
    if (h === "generativelanguage.googleapis.com") {
      const out = (content: object) => reply({ id: "int_1", status: "completed", steps: [{ type: "model_output", content: [content] }], usage: { total_input_tokens: 100, total_output_tokens: 50 } });
      if (c.method === "GET") return out({ type: "video", uri: "https://generativelanguage.googleapis.com/v1beta/files/x:download?alt=media", mime_type: "video/mp4" }).clone();
      const t = c.body.response_format?.type;
      if (t === "image") return out({ type: "image", data: assets.jpg.toString("base64"), mime_type: "image/jpeg" });
      if (t === "audio") return out({ type: "audio", data: assets.mp3.toString("base64"), mime_type: "audio/mpeg" });
      if (t === "video") return reply({ id: "int_1", status: "in_progress" });
      return out({ type: "text", text: JSON.stringify({ action: "She lifts the bottle", shot: "Medium close-up" }) });
    }
    if (h === "queue.fal.run") {
      const base = "https://queue.fal.run/bytedance/omnihuman/requests/r1";
      if (c.method === "POST") return reply({ request_id: "r1", status_url: `${base}/status`, response_url: base });
      return url.endsWith("/status") ? reply({ status: "COMPLETED" }) : reply({ video: { url: "https://v3.fal.media/files/x.mp4" } });
    }
    if (h === "v3.fal.media") return new Response(new Uint8Array(assets.clip));
    if (h === "api.elevenlabs.io") {
      const text: string = c.body.text, step = 2.6 / text.length;
      return reply({ audio_base64: assets.mp3.toString("base64"), alignment: { characters: [...text], character_start_times_seconds: [...text].map((_, i) => i * step), character_end_times_seconds: [...text].map((_, i) => (i + 1) * step) } });
    }
    throw new Error(`Appel externe inattendu : ${url}`);
  };
  return { calls, restore: () => { globalThis.fetch = real; } };
}
/** Téléchargement du fichier vidéo Google, servi à part car il partage l'hôte de l'API. */
export const googleFile = (c: Call) => (c.url.includes(":download") ? new Response(new Uint8Array(assets.clip)) : undefined);

export async function newUser() {
  const email = `t${crypto.randomUUID()}@example.com`, password = "motdepasse-9X";
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { company: "Test" } });
  if (error) throw error;
  const { data: m } = await admin().from("workspace_members").select("workspace_id").eq("user_id", data.user.id).single();
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password });
  return { userId: data.user.id, ws: m!.workspace_id as string, client, drop: async () => { await admin().from("workspaces").delete().eq("id", m!.workspace_id); await admin().auth.admin.deleteUser(data.user.id); } };
}
export const credits = async (ws: string) => (await admin().from("workspaces").select("credits").eq("id", ws).single()).data!.credits as number;
