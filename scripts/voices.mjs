// Télécharge les voix libres (Supertonic 3, 130 Mo) dans vendor/voix, avec contrôle d'empreinte.
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import bz2 from "unbzip2-stream";

const NAME = "sherpa-onnx-supertonic-3-tts-int8-2026-05-11", SHA = "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427", DIR = "vendor/voix";
if (existsSync(`${DIR}/voice.bin`)) { console.log("Voix libres déjà présentes."); process.exit(0); }
const url = `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NAME}.tar.bz2`;
let bytes;
for (let i = 0; !bytes; i++) {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(180_000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); bytes = Buffer.from(await r.arrayBuffer()); }
  catch (e) { if (i >= 2) { console.error(`Voix libres indisponibles : ${e.message}`); process.exit(1); } }
}
if (createHash("sha256").update(bytes).digest("hex") !== SHA) { console.error("Voix libres : empreinte inattendue, fichier refusé."); process.exit(1); }
mkdirSync(DIR, { recursive: true });
// bzip2 du système si possible, dix fois plus rapide ; sinon la version JavaScript.
const fast = spawnSync("bzip2", ["--help"], { stdio: "ignore" }).status === 0;
const tar = spawn("tar", [fast ? "xj" : "x", "-C", DIR, "--strip-components=1"], { stdio: ["pipe", "inherit", "inherit"] });
const done = new Promise((ok, no) => tar.on("exit", (c) => (c === 0 ? ok() : no(new Error(`tar ${c}`)))));
await (fast ? pipeline(Readable.from([bytes]), tar.stdin) : pipeline(Readable.from([bytes]), bz2(), tar.stdin));
await done;
console.log("Voix libres installées.");
