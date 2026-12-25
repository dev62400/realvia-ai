import { hostname } from "node:os";
import { admin } from "../src/core/db";
import { ProviderError } from "../src/core/providers";
import { handlers, onFailure, type Job } from "./handlers";

export const id = `${hostname()}-${process.pid}`;
export const log = (m: string, x: object = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), worker: id, m, ...x }));

/** Exécute un job : relance les incidents passagers, rembourse les échecs définitifs. */
export async function run(job: Job) {
  const t0 = Date.now();
  const beat = setInterval(() => void admin().from("jobs").update({ heartbeat_at: new Date().toISOString() }).eq("id", job.id).then(), 20_000);
  try {
    if (job.attempts > job.max_attempts + 2) throw new ProviderError("La génération a été interrompue trop de fois.", false);
    await handlers[job.type]!(job);
    await admin().from("jobs").update({ status: "succeeded", finished_at: new Date().toISOString(), error: null }).eq("id", job.id);
    log("terminé", { job: job.id, type: job.type, ms: Date.now() - t0 });
  } catch (e) {
    const known = e instanceof ProviderError;
    const detail = e instanceof Error ? e.message : String(e);
    if ((known ? e.retryable : true) && job.attempts < job.max_attempts) {
      const wait = 5 * 3 ** (job.attempts - 1);
      await admin().from("jobs").update({ status: "queued", locked_by: null, error: detail, run_after: new Date(Date.now() + wait * 1000).toISOString() }).eq("id", job.id);
      log("relance", { job: job.id, type: job.type, wait, detail });
    } else {
      await admin().rpc("fail_job", { p_job: job.id, p_error: detail });
      await onFailure(job, known ? e.userMessage : "Une erreur interne est survenue. Vos crédits ont été remboursés.").catch((x) => log("état non mis à jour", { detail: String(x) }));
      log("échec", { job: job.id, type: job.type, detail });
    }
  } finally { clearInterval(beat); }
}
