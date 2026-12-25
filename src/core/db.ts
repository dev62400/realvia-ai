import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { env } from "./env";
import { kick } from "./kick";

let client: SupabaseClient | null = null;
/** Client à droits complets : serveur et worker uniquement. Toujours filtrer par workspace_id. */
export function admin(): SupabaseClient {
  const auth = { persistSession: false, autoRefreshToken: false };
  return (client ??= env.supabaseSecret
    ? createClient(env.supabaseUrl, env.supabaseSecret, { auth })
    : createClient(env.supabaseUrl, env.supabasePublishable, { auth, global: { headers: { "x-realvia-server": env.serverKey! } } }));
}

export function ok<T>(r: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (r.error) throw new Error(r.error.message);
  if (r.data === null || r.data === undefined) throw new Error("Élément introuvable.");
  return r.data as NonNullable<T>;
}
export function done(r: { error: { message: string } | null }) { if (r.error) throw new Error(r.error.message); }

const bucket = () => admin().storage.from("media");
export async function putMedia(path: string, bytes: Buffer, contentType: string): Promise<string> {
  const { error } = await bucket().upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`Stockage : ${error.message}`);
  return path;
}
export async function getMedia(path: string): Promise<Buffer> {
  const { data, error } = await bucket().download(path);
  if (error) throw new Error(`Stockage : ${error.message}`);
  return Buffer.from(await data.arrayBuffer());
}
/** En mode personnel, le navigateur ne voit pas la base : ses fichiers passent par `/sb`, relayé par le site (next.config.ts). */
export const browserUrl = (url: string) => (env.personal ? url.replace(env.supabaseUrl, "/sb") : url);
export async function signedUrl(path: string, seconds: number, download?: string): Promise<string> {
  const { data, error } = await bucket().createSignedUrl(path, seconds, download ? { download } : undefined);
  if (error) throw new Error(`Stockage : ${error.message}`);
  return browserUrl(data.signedUrl);
}

export type NewJob = { type: "product_analyze" | "character_generate" | "scene_keyframe" | "scene_animate" | "project_render"; target_id: string; project_id?: string; scene_id?: string; credits?: number };
export async function enqueue(workspaceId: string, reason: string, jobs: NewJob[]): Promise<"ok" | "insufficient_credits" | "suspended" | "already_running"> {
  const { data, error } = await admin().rpc("enqueue_jobs", { p_workspace: workspaceId, p_reason: reason, p_jobs: jobs });
  if (error) throw new Error(error.message);
  if (data === "ok") await kick(jobs.length);
  return data;
}
export async function moveCredits(workspaceId: string, delta: number, reason: string, ref?: string): Promise<boolean> {
  const { data, error } = await admin().rpc("move_credits", { p_workspace: workspaceId, p_delta: delta, p_reason: reason, p_ref: ref ?? null });
  if (error) throw new Error(error.message);
  return data;
}
