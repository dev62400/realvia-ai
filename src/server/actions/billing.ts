"use server";
import { redirect } from "next/navigation";
import { admin, done } from "@/core/db";
import { env } from "@/core/env";
import { PACKS, PLANS } from "@/core/plans";
import { act, UserError } from "../action";
import { stripe } from "../stripe";
import type { Session } from "../session";

async function customer(s: Session): Promise<string> {
  if (s.workspace.stripe_customer_id) return s.workspace.stripe_customer_id;
  const c = await stripe()!.customers.create({ email: s.email, name: s.workspace.name, metadata: { workspace_id: s.workspace.id } });
  done(await admin().from("workspaces").update({ stripe_customer_id: c.id }).eq("id", s.workspace.id));
  return c.id;
}
const need = () => { const st = stripe(); if (!st) throw new UserError("Le paiement n'est pas encore configuré sur cette plateforme."); return st; };

export async function checkout(kind: "plan" | "pack", id: string) {
  const r = await act(async (s) => {
    if (s.isAdmin) throw new UserError("Votre compte administrateur est déjà illimité.");
    const st = need();
    const urls = { success_url: `${env.appUrl}/app/abonnement?paiement=ok`, cancel_url: `${env.appUrl}/app/abonnement` };
    const common = { customer: await customer(s), billing_address_collection: "required" as const, tax_id_collection: { enabled: true }, automatic_tax: { enabled: env.stripeTax }, customer_update: { name: "auto" as const, address: "auto" as const }, ...urls };
    if (kind === "pack") {
      const p = PACKS.find((x) => x.id === id);
      if (!p) throw new UserError("Pack inconnu.");
      const c = await st.checkout.sessions.create({ ...common, mode: "payment", metadata: { workspace_id: s.workspace.id, pack: p.id }, invoice_creation: { enabled: true }, line_items: [{ quantity: 1, price_data: { currency: "eur", tax_behavior: "exclusive", unit_amount: p.priceEur * 100, product_data: { name: `Realvia AI · ${p.credits} crédits` } } }] });
      return c.url!;
    }
    const p = PLANS.find((x) => x.id === id && x.priceEur > 0);
    if (!p) throw new UserError("Offre inconnue.");
    if (s.workspace.stripe_subscription_id) throw new UserError("Vous avez déjà un abonnement. Utilisez « Gérer mon abonnement » pour le résilier avant d'en changer.");
    const metadata = { workspace_id: s.workspace.id, plan: p.id };
    const c = await st.checkout.sessions.create({ ...common, mode: "subscription", metadata, subscription_data: { metadata }, line_items: [{ quantity: 1, price_data: { currency: "eur", tax_behavior: "exclusive", unit_amount: p.priceEur * 100, recurring: { interval: "month" }, product_data: { name: `Realvia AI ${p.name}` } } }] });
    return c.url!;
  });
  if (r.ok) redirect(r.data);
  return r;
}

export async function portal() {
  const r = await act(async (s) => (await need().billingPortal.sessions.create({ customer: await customer(s), return_url: `${env.appUrl}/app/abonnement` })).url);
  if (r.ok) redirect(r.data);
  return r;
}
