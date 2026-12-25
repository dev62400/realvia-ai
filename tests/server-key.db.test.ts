// Clé limitée au serveur Realvia et invitation à usage unique.
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, expect, it } from "vitest";
import { admin } from "@/core/db";
import { newUser } from "./fakes";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!, PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const key = randomBytes(32).toString("base64url"), code = randomBytes(24).toString("base64url");
const sql = (q: string) => execFileSync("docker", ["exec", "supabase_db_realvia-ai", "psql", "-U", "postgres", "-qAtc", q], { encoding: "utf8" }).trim();
const hash = (s: string) => `'\\x${createHash("sha256").update(s).digest("hex")}'`;
const withKey = (k?: string) => createClient(URL_, PUB, { auth: { persistSession: false }, global: k ? { headers: { "x-realvia-server": k } } : {} });
let u: Awaited<ReturnType<typeof newUser>>;
beforeAll(async () => { sql(`insert into private.server_keys (hash, label) values (${hash(key)}, 'test'); insert into private.invites (hash) values (${hash(code)})`); u = await newUser(); });
afterAll(async () => { sql(`delete from private.server_keys where label = 'test'; delete from private.invites where hash = ${hash(code)}`); await u.drop(); });

it("sans clé ou avec une mauvaise clé, rien n'est accessible", async () => {
  for (const k of [undefined, "x".repeat(43), key.slice(0, -1), `${key}x`]) {
    const c = withKey(k);
    expect((await c.from("workspaces").select("id")).error).toBeTruthy();
    expect((await c.from("jobs").insert({ workspace_id: u.ws, type: "project_render" })).error).toBeTruthy();
    expect((await c.rpc("move_credits", { p_workspace: u.ws, p_delta: 999, p_reason: "vol" })).error).toBeTruthy();
    expect((await c.rpc("create_invited_account", { p_code: code, p_email: "a@example.com", p_password: "motdepasse", p_name: "a", p_company: "" })).error).toBeTruthy();
    expect((await c.storage.from("media").upload(`${u.ws}/x.txt`, Buffer.from("x"))).error).toBeTruthy();
    expect((await c.storage.from("media").createSignedUrl(`${u.ws}/uploads/a.jpg`, 60)).error).toBeTruthy();
  }
  // Un client connecté qui ajouterait l'en-tête garde ses propres droits, même avec la bonne clé.
  const token = (await u.client.auth.getSession()).data.session!.access_token;
  const mix = createClient(URL_, PUB, { auth: { persistSession: false }, global: { headers: { "x-realvia-server": key, authorization: `Bearer ${token}` } } });
  expect((await mix.from("workspaces").update({ credits: 9999 }).eq("id", u.ws)).error).toBeTruthy();
});

it("avec la clé, le serveur travaille sur Realvia et seulement là", async () => {
  const c = withKey(key), path = `${u.ws}/uploads/${crypto.randomUUID()}.txt`;
  expect((await c.from("workspaces").select("credits").eq("id", u.ws).single()).data).toEqual({ credits: 60 });
  expect((await c.rpc("move_credits", { p_workspace: u.ws, p_delta: -10, p_reason: "test" })).data).toBe(true);
  const b = c.storage.from("media");
  const up = await b.createSignedUploadUrl(path);
  expect(up.error).toBeNull();
  expect((await fetch(up.data!.signedUrl, { method: "PUT", headers: { "content-type": "text/plain" }, body: "bonjour" })).ok).toBe(true);
  expect((await b.upload(path, Buffer.from("remplacé"), { upsert: true, contentType: "text/plain" })).error).toBeNull();
  expect(await (await b.download(path)).data!.text()).toBe("remplacé");
  expect((await b.copy(path, `${path}.copie`)).error).toBeNull();
  expect((await b.list(`${u.ws}/uploads`)).data!.length).toBe(2);
  expect(await (await fetch((await b.createSignedUrl(path, 60)).data!.signedUrl)).text()).toBe("remplacé");
  expect((await b.remove([path, `${path}.copie`])).data).toHaveLength(2);
  expect((await c.auth.admin.listUsers()).error).toBeTruthy();
  expect((await c.storage.createBucket("autre")).error).toBeTruthy();
});

it("l'invitation crée un seul compte administrateur, qui peut se connecter et être supprimé", async () => {
  const c = withKey(key), email = `Invite-${Date.now()}@example.com`, make = (p_code: string, p_email: string) => c.rpc("create_invited_account", { p_code, p_email, p_password: "motdepasse-9X", p_name: "Camille", p_company: "Atelier" });
  expect((await make("mauvais-code-mauvais-code", email)).data).toBe("invalid");
  expect((await make(code, email)).data).toBe("ok");
  expect((await make(code, `autre-${email}`)).data).toBe("invalid");
  const me = withKey(), { data, error } = await me.auth.signInWithPassword({ email, password: "motdepasse-9X" });
  expect(error).toBeNull();
  expect((await admin().from("profiles").select("role, full_name").eq("id", data.user!.id).single()).data).toEqual({ role: "admin", full_name: "Camille" });
  expect((await c.rpc("delete_account", { p_user: data.user!.id })).error).toBeNull();
  expect((await withKey().auth.signInWithPassword({ email, password: "motdepasse-9X" })).error).toBeTruthy();
});
