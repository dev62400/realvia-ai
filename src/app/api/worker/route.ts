import { after } from "next/server";
import { admin } from "@/core/db";
import { isWorkerCall, kick } from "@/core/kick";
import type { Job } from "../../../../worker/handlers";
import { id, log, run } from "../../../../worker/run";

export const maxDuration = 300;
/** Au-delà, on passe la main à un nouvel appel : un montage commencé doit pouvoir finir avant la limite. */
const BUDGET = 60_000;

async function drain() {
  const t0 = Date.now();
  await admin().rpc("requeue_stale_jobs");
  while (Date.now() - t0 < BUDGET) {
    const { data, error } = await admin().rpc("claim_job", { p_worker: id });
    if (error) throw new Error(error.message);
    const job = (data as Job[])[0];
    if (!job) return;
    await run(job);
  }
  await kick();
}

export async function POST(req: Request) {
  if (!isWorkerCall(req.headers.get("authorization"))) return new Response("Non autorisé", { status: 401 });
  after(() => drain().catch((e) => log("file indisponible", { detail: String(e) })));
  return new Response(null, { status: 202 });
}
