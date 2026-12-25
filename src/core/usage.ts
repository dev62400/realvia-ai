import { admin } from "./db";
import { ProviderError, type Result, type Usage } from "./providers";

export type Ctx = { workspaceId: string; projectId?: string | null; jobId?: string | null };

export async function record(ctx: Ctx, u: Usage, ok: boolean, latencyMs?: number, error?: string) {
  const { error: e } = await admin().from("api_calls").insert({
    workspace_id: ctx.workspaceId, project_id: ctx.projectId ?? null, job_id: ctx.jobId ?? null,
    provider: u.provider, model: u.model, operation: u.operation, units: u.units, unit: u.unit, cost_usd: u.costUsd, ok, latency_ms: latencyMs ?? null, error: error?.slice(0, 800) ?? null,
  });
  if (e) console.error("Coût non enregistré :", e.message);
}

/** Exécute un appel fournisseur et consigne son coût réel, réussite ou échec. */
export async function track<T>(ctx: Ctx, operation: string, fn: () => Promise<Result<T>>): Promise<T> {
  const t0 = Date.now();
  try {
    const r = await fn();
    await record(ctx, r.usage, true, Date.now() - t0);
    return r.value;
  } catch (e) {
    if (e instanceof ProviderError) await record(ctx, { provider: "erreur", model: "", operation, units: 0, unit: "", costUsd: 0 }, false, Date.now() - t0, e.message);
    throw e;
  }
}
