import "server-only";
import { admin } from "@/core/db";
import { env } from "@/core/env";
import { kick } from "@/core/kick";

/** Rattrape une relance prévue ou un montage coupé en route, tant que l'utilisateur garde une page ouverte. */
export async function nudge(workspaceId: string): Promise<void> {
  if (!env.onDemand) return;
  const now = Date.now(), iso = (t: number) => new Date(t).toISOString();
  const { count } = await admin().from("jobs").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId)
    .or(`and(status.eq.queued,run_after.lt.${iso(now - 3000)}),and(status.eq.running,heartbeat_at.lt.${iso(now - 125_000)})`);
  if (count) await kick();
}
