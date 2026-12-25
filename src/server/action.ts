import "server-only";
import { unstable_rethrow } from "next/navigation";
import { ZodError } from "zod";
import { ProviderError } from "@/core/providers";
import { requireSession, type Session } from "./session";

export type Done<T = unknown> = { ok: true; data: T; error?: undefined } | { ok?: undefined; error: string };
export class UserError extends Error {}

/** Enveloppe commune : session vérifiée, erreurs prévues affichées, erreurs internes masquées. */
export async function act<T>(fn: (s: Session) => Promise<T>): Promise<Done<T>> {
  try {
    const s = await requireSession();
    if (s.workspace.suspended) return { error: "Cet espace est suspendu. Contactez le support." };
    return { ok: true, data: await fn(s) };
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { error: e.message };
    if (e instanceof ProviderError) return { error: e.userMessage };
    if (e instanceof ZodError) return { error: `Vérifiez votre saisie : ${e.issues[0]?.path.join(" ")} ${e.issues[0]?.message}`.trim() };
    if (e instanceof Error && e.message === "Élément introuvable.") return { error: e.message };
    console.error("Action échouée :", e);
    return { error: "Une erreur est survenue. Réessayez dans un instant." };
  }
}
