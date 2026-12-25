// Realvia sur une seule machine, pour une seule personne, sans clé ni service externe : base locale, site et worker.
// `--prepare` installe et compile sans lancer le site.
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const say = (m) => console.log(`\n\x1b[1;35m▸ ${m}\x1b[0m`);
const bin = (name) => `node_modules/.bin/${name}`;
const step = (cmd, args, env = {}) => { const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } }); if (r.status !== 0) { console.error(`\nÉtape échouée : ${cmd} ${args.join(" ")}`); process.exit(1); } };
const up = async () => (await fetch("http://localhost:3000/transparence", { signal: AbortSignal.timeout(3000) }).catch(() => null))?.ok ?? false;

const { CODESPACE_NAME: name, GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN: domain } = process.env;
const url = name ? `https://${name}-3000.${domain ?? "app.github.dev"}` : "http://localhost:3000";
if (await up()) { say(`Realvia tourne déjà : ${url}`); process.exit(0); }

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
// Au réveil d'une machine en pause, Docker met parfois plus d'une minute à répondre.
const docker = () => spawnSync("docker", ["info"], { stdio: "ignore", timeout: 10_000 }).status === 0;
if (!docker()) {
  say("Réveil de Docker, une à deux minutes");
  for (let i = 0; !docker(); i++) { if (i > 80) { console.error("Docker ne répond pas. Vérifiez qu'il est installé et lancé."); process.exit(1); } await pause(3000); }
}

say("Base de données (la première fois, quelques minutes)");
const start = ["start", "-x", "realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor"];
// Juste après le réveil, la base peut encore redémarrer : on laisse deux chances avant d'abandonner.
for (let i = 0; i < 2 && spawnSync(bin("supabase"), start, { stdio: "inherit" }).status !== 0; i++) { console.log("La base n'est pas encore prête, nouvel essai…"); await pause(10_000); }
step(bin("supabase"), start);
step(bin("supabase"), ["migration", "up"]);
const status = Object.fromEntries(execFileSync(bin("supabase"), ["status", "-o", "env"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").map((l) => /^([A-Z0-9_]+)="?(.*?)"?$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2]]));

const env = {
  REALVIA_PERSO: "1", APP_URL: url,
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: status.SECRET_KEY,
  WORKER_CONCURRENCY: process.env.WORKER_CONCURRENCY ?? "2", NEXT_TELEMETRY_DISABLED: "1",
};
if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SECRET_KEY) { console.error("La base de données n'a pas donné ses clés."); process.exit(1); }

// Recompile seulement quand le code ou l'adresse de la base a changé.
const files = execFileSync("git", ["ls-files", "-s", "src", "worker", "package-lock.json", "next.config.ts"], { encoding: "utf8" }) + execFileSync("git", ["diff", "HEAD", "--", "src", "worker", "next.config.ts"], { encoding: "utf8", maxBuffer: 1e8 });
const stamp = createHash("sha256").update(files + env.NEXT_PUBLIC_SUPABASE_URL + env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).digest("hex"), mark = ".next/realvia-perso";
if (!existsSync(mark) || !existsSync("dist/worker.mjs") || readFileSync(mark, "utf8") !== stamp) {
  say("Préparation du site");
  spawnSync("node", ["scripts/voices.mjs"], { stdio: "inherit" }); // sans elles, Realvia marche, mais sans voix off
  step("npm", ["run", "build"], env);
  step("npm", ["run", "build:worker"], env);
  writeFileSync(mark, stamp);
}
if (process.argv.includes("--prepare")) { say("Prêt."); process.exit(0); }

const app = spawn(process.execPath, ["scripts/solo.mjs"], { stdio: "inherit", env: { ...process.env, ...env, PORT: "3000" } });
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => app.kill(s));
app.on("exit", (c) => process.exit(c ?? 1));
for (let i = 0; i < 60 && !(await up()); i++) await pause(1000);
say(`Realvia est prêt : ${url}`);
