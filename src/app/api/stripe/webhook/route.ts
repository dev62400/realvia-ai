import { env } from "@/core/env";
import { handleEvent, stripe } from "@/server/stripe";

export async function POST(req: Request) {
  const st = stripe(), secret = env.stripeWebhook, sig = req.headers.get("stripe-signature");
  if (!st || !secret) return new Response("Stripe non configuré", { status: 503 });
  let event;
  try { event = await st.webhooks.constructEventAsync(await req.text(), sig ?? "", secret); } catch { return new Response("Signature invalide", { status: 400 }); }
  try { await handleEvent(event); } catch (e) {
    console.error("Webhook Stripe :", event.id, event.type, e);
    return new Response("Erreur", { status: 500 }); // Stripe renverra l'événement
  }
  return Response.json({ received: true });
}
