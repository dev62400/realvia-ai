// Worker de génération : prend les jobs dans Postgres, les exécute, les relance ou les rembourse.
// Lancez-en autant que nécessaire : `for update skip locked` garantit qu'un job n'est pris qu'une fois.
import { admin } from "../src/core/db";
import { env } from "../src/core/env";
import { capabilities } from "../src/core/providers";
import type { Job } from "./handlers";
import { id, log, run } from "./run";

const slots = Math.max(1, Number(process.env.WORKER_CONCURRENCY ?? 4));
const active = new Map<string, Promise<void>>();
let stopping = false;

async function loop() {
  let sweep = 0;
  while (!stopping) {
    try {
      if (Date.now() - sweep > 30_000) { sweep = Date.now(); const { data } = await admin().rpc("requeue_stale_jobs"); if (data) log("jobs repris", { n: data }); }
      let claimed = false;
      if (active.size < slots) {
        const { data, error } = await admin().rpc("claim_job", { p_worker: id });
        if (error) throw new Error(error.message);
        const job = (data as Job[])[0];
        if (job) { claimed = true; active.set(job.id, run(job).catch((e) => log("erreur", { detail: String(e) })).finally(() => active.delete(job.id))); }
      }
      if (!claimed) await new Promise((r) => setTimeout(r, 1200));
    } catch (e) { log("file indisponible", { detail: String(e) }); await new Promise((r) => setTimeout(r, 5000)); }
  }
}

for (const s of ["SIGTERM", "SIGINT"] as const) process.on(s, () => {
  if (stopping) return;
  stopping = true;
  log("arrêt demandé", { enCours: active.size });
  // Au-delà du délai, les jobs restants sont repris par un autre worker grâce au battement de cœur.
  void Promise.race([Promise.allSettled(active.values()), new Promise((r) => setTimeout(r, 25_000))]).then(() => process.exit(0));
});

const caps = capabilities();
log("démarré", { slots, moteurs: caps.engines, bacASable: env.sandbox });
if (env.sandbox && process.env.NODE_ENV === "production") log("ATTENTION : le bac à sable est actif en production");
void loop();
