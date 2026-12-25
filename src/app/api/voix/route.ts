import { z } from "zod";
import { isWorkerCall } from "@/core/kick";
import { synthesise } from "@/core/providers/libre";

export const maxDuration = 60;
const input = z.object({ text: z.string().min(1).max(600), voice: z.string().max(10), lang: z.string().length(2) });

/** Calcul d'une voix libre. Réservé au serveur : le modèle, trop lourd pour les autres fonctions, n'est joint qu'ici. */
export async function POST(req: Request) {
  if (!isWorkerCall(req.headers.get("authorization"))) return new Response("Non autorisé", { status: 401 });
  const v = input.safeParse(await req.json().catch(() => null));
  if (!v.success) return new Response("Requête invalide", { status: 400 });
  try {
    return new Response(new Uint8Array(await synthesise(v.data.text, v.data.voice, v.data.lang)), { headers: { "content-type": "application/octet-stream", "cache-control": "no-store" } });
  } catch (e) { console.error("Voix libre :", e); return new Response("Échec", { status: 500 }); }
}
