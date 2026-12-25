// Site et worker dans un même conteneur, pour un petit serveur unique. Si l'un s'arrête, tout s'arrête et l'hébergeur relance.
import { spawn } from "node:child_process";

const start = (args) => spawn(process.execPath, args, { stdio: "inherit" });
const kids = [start(["node_modules/next/dist/bin/next", "start"]), start(["dist/worker.mjs"])];
let code = 0, stopping = false;
const stop = (c) => { if (stopping) return; stopping = true; code = c; for (const k of kids) k.kill("SIGTERM"); setTimeout(() => process.exit(code), 28_000).unref(); };
for (const s of ["SIGTERM", "SIGINT"]) process.on(s, () => stop(0));
let left = kids.length;
for (const k of kids) k.on("exit", (c) => { stop(c || 1); if (--left === 0) process.exit(code); });
