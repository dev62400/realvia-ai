import "server-only";
import Stripe from "stripe";
import { admin, moveCredits } from "@/core/db";
import { env } from "@/core/env";
import { PACKS, PLANS } from "@/core/plans";

let client: Stripe | null = null;
export function stripe(): Stripe | null {
  if (!env.stripe) return null;
  return (client ??= new Stripe(env.stripe));
}

const day = (s: number | null | undefined) => (s ? new Date(s * 1000).toISOString() : null);

/** Traite un événement Stripe vérifié. Rejouer le même événement ne crédite jamais deux fois. */
export async function handleEvent(e: Stripe.Event): Promise<void> {
  const db = admin();
  const pay = async (row: { workspace_id: string; stripe_ref: string; kind: string; label: string; amount_cents: number; currency: string }) => {
    const { error } = await db.from("payments").upsert(row, { onConflict: "stripe_ref", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
  };
  const credit = async (ws: string, n: number, reason: string, ref: string) => { if (!(await moveCredits(ws, n, reason, ref))) throw new Error(`Espace introuvable : ${ws}`); };

  if (e.type === "checkout.session.completed" || e.type === "checkout.session.async_payment_succeeded") {
    const c = e.data.object, ws = c.metadata?.workspace_id;
    if (!ws) return;
    if (c.mode === "payment" && c.payment_status === "paid") {
      const pack = PACKS.find((p) => p.id === c.metadata?.pack);
      if (!pack) return;
      await credit(ws, pack.credits, `Achat de ${pack.credits} crédits`, `stripe:${c.id}`);
      await pay({ workspace_id: ws, stripe_ref: c.id, kind: "pack", label: `${pack.credits} crédits`, amount_cents: c.amount_total ?? 0, currency: c.currency ?? "eur" });
    }
    return;
  }

  if (e.type === "customer.subscription.created" || e.type === "customer.subscription.updated" || e.type === "customer.subscription.deleted") {
    const s = e.data.object, ws = s.metadata.workspace_id;
    if (!ws) return;
    const live = ["active", "trialing", "past_due"].includes(s.status);
    const { data } = await db.from("workspaces").select("stripe_subscription_id").eq("id", ws).maybeSingle();
    // La fin d'un ancien abonnement ne doit pas désactiver celui qui l'a remplacé.
    if (!live && data?.stripe_subscription_id && data.stripe_subscription_id !== s.id) return;
    const { error } = await db.from("workspaces").update({
      plan: live ? (PLANS.find((p) => p.id === s.metadata.plan) ?? PLANS[0]!).id : "decouverte", stripe_subscription_id: live ? s.id : null, subscription_status: s.status, current_period_end: day(s.items.data[0]?.current_period_end),
    }).eq("id", ws);
    if (error) throw new Error(error.message);
    return;
  }

  if (e.type === "invoice.paid") {
    const inv = e.data.object, sub = inv.parent?.subscription_details, ws = sub?.metadata?.workspace_id;
    const plan = PLANS.find((p) => p.id === sub?.metadata?.plan);
    if (!ws || !plan || !inv.id) return;
    // Seuls le premier paiement et les renouvellements ouvrent droit aux crédits du mois.
    if (inv.billing_reason === "subscription_create" || inv.billing_reason === "subscription_cycle") await credit(ws, plan.credits, `Crédits ${plan.name}`, `stripe:${inv.id}`);
    if (inv.amount_paid > 0) await pay({ workspace_id: ws, stripe_ref: inv.id, kind: "subscription", label: `Offre ${plan.name}`, amount_cents: inv.amount_paid, currency: inv.currency });
  }
}
