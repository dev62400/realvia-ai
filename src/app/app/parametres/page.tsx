import type { Metadata } from "next";
import { PageHead } from "@/components/ui";
import { env } from "@/core/env";
import { capabilities } from "@/core/providers";
import { requireSession } from "@/server/session";
import { AccountForm, DeleteAccount } from "./form";
export const metadata: Metadata = { title: "Paramètres" };
export default async function Page() {
  const s = await requireSession(), c = capabilities();
  const rows: [string, string, boolean, string][] = [
    ["Google Gemini", "GEMINI_API_KEY", c.google, "Scripts, personnages et images avec Nano Banana, voix et vidéo. Suffit pour produire une vraie publicité en mode Tout-en-un. Facturation à activer." + (c.textOnly ? " Mode gratuit actif : seuls les textes sont utilisés." : "")],
    ["fal.ai", "FAL_KEY", c.fal, "Débloque le mode Voix verrouillée (OmniHuman) et les plans produit Kling. Crédit prépayé."],
    ["ElevenLabs", "ELEVENLABS_API_KEY", c.elevenlabs, "Voix plus expressives et sous-titres calés au mot près. Offre payante requise pour l'usage commercial."],
    ["Stripe", "STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET", !!env.stripe && !!env.stripeWebhook, "Abonnements et achats de crédits."],
  ];
  return <><PageHead title="Paramètres" /><div className="grid grid-cols-[minmax(0,1fr)] gap-14 lg:grid-cols-2">
    <section><h2 className="mb-5 text-[19px]">Compte</h2><AccountForm fullName={s.fullName} company={s.workspace.name} email={s.email} /></section>
    <div className="space-y-14">
      {s.isAdmin && <section><h2 className="text-[19px]">Services connectés</h2><p className="mt-1 mb-4 text-[14px] text-mute">Les clés se définissent dans l&apos;environnement du serveur et du worker. Elles ne sont jamais envoyées au navigateur.</p><ul>{rows.map(([n, k, on, t]) => <li key={k} className="border-b border-line py-3.5"><p className="flex items-center justify-between gap-3"><span className="font-medium">{n}</span><span className={on ? "text-[13.5px] text-good" : "text-[13.5px] text-warn"}>{on ? "Connecté" : "Clé manquante"}</span></p><p className="mt-0.5 text-[14px] text-mute">{t}</p>{!on && <code className="mt-1.5 inline-block rounded bg-raised px-1.5 py-0.5 text-[12.5px]">{k}</code>}</li>)}</ul></section>}
      <section><h2 className="mb-3 text-[19px]">Supprimer le compte</h2><DeleteAccount /></section>
    </div></div></>;
}
