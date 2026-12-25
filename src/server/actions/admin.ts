"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { REPORT_CATEGORIES } from "@/core/catalog";
import { admin, done, moveCredits } from "@/core/db";
import { act, UserError } from "../action";
import { requireAdmin } from "../session";

async function asAdmin(action: string, target: string, fn: () => Promise<void>) {
  const s = await requireAdmin();
  return act(async () => {
    await fn();
    done(await admin().from("admin_log").insert({ admin_id: s.userId, action, target }));
    revalidatePath("/admin");
  });
}

export async function adjustCredits(workspaceId: string, delta: number) {
  return asAdmin(`crédits ${delta > 0 ? "+" : ""}${delta}`, workspaceId, async () => {
    const n = z.number().int().min(-100000).max(100000).refine((x) => x !== 0, "Indiquez un nombre.").parse(delta);
    if (!(await moveCredits(z.uuid().parse(workspaceId), n, "Ajustement par l'équipe Realvia"))) throw new UserError("Le solde ne peut pas devenir négatif.");
  });
}
export async function setSuspended(workspaceId: string, suspended: boolean) {
  return asAdmin(suspended ? "suspension" : "réactivation", workspaceId, async () => done(await admin().from("workspaces").update({ suspended: !!suspended }).eq("id", z.uuid().parse(workspaceId))));
}
export async function resolveReport(id: string) {
  return asAdmin("signalement traité", id, async () => done(await admin().from("reports").update({ status: "resolved" }).eq("id", z.uuid().parse(id))));
}

export async function submitReport(_: { error?: string; notice?: string }, f: FormData): Promise<{ error?: string; notice?: string }> {
  if (f.get("site")) return { notice: "Merci, votre signalement a été transmis." }; // piège à robots
  const r = z.object({ email: z.email(), ref: z.string().trim().min(3).max(500), category: z.enum(REPORT_CATEGORIES.map((c) => c.id) as [string, ...string[]]), details: z.string().trim().min(10).max(3000) }).safeParse(Object.fromEntries(f));
  if (!r.success) return { error: "Remplissez tous les champs, avec au moins une phrase d'explication." };
  const { count } = await admin().from("reports").select("id", { count: "exact", head: true }).eq("reporter_email", r.data.email).gt("created_at", new Date(Date.now() - 3600_000).toISOString());
  if ((count ?? 0) >= 5) return { error: "Vous avez déjà envoyé plusieurs signalements. Réessayez dans une heure." };
  const { error } = await admin().from("reports").insert({ reporter_email: r.data.email, content_ref: r.data.ref, category: r.data.category, details: r.data.details });
  if (error) return { error: "Envoi impossible pour le moment. Réessayez." };
  return { notice: "Merci, votre signalement a été transmis. Nous vous répondrons par e-mail." };
}
