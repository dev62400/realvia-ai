import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "./env";

// Hébergement sans programme permanent (Vercel) : chaque mise en file réveille `/api/worker`, qui vide la file puis s'arrête.
const token = () => createHmac("sha256", (env.supabaseSecret ?? env.serverKey)!).update("realvia-worker").digest("hex");
export const workerAuth = () => `Bearer ${token()}`;
export function isWorkerCall(header: string | null): boolean {
  const a = Buffer.from(header ?? ""), b = Buffer.from(workerAuth());
  return a.length === b.length && timingSafeEqual(a, b);
}
export async function kick(n = 1): Promise<void> {
  if (!env.onDemand) return;
  const call = () => fetch(`${env.appUrl}/api/worker`, { method: "POST", headers: { authorization: workerAuth() }, signal: AbortSignal.timeout(8000) });
  const rs = await Promise.allSettled(Array.from({ length: Math.min(4, Math.max(1, n)) }, call));
  // Un réveil manqué n'est pas grave : la page ouverte par l'utilisateur en déclenche un autre.
  for (const r of rs) if (r.status === "rejected" || !r.value.ok) console.error("Réveil du montage impossible :", r.status === "rejected" ? String(r.reason) : r.value.status);
}
