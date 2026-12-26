import type { Metadata } from "next";
import { NewCharacter } from "@/components/create-pages";
import { FreeCharacter } from "@/components/free-character";
import { PageHead } from "@/components/ui";
import { capabilities, listVoices } from "@/core/providers";
import type { Product } from "@/core/types";
import { list, requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Nouveau personnage" };
export default async function Page() {
  const s = await requireSession(), voices = await listVoices();
  if (capabilities().image) return <><PageHead title="Nouveau personnage" /><NewCharacter voices={voices} /></>;
  const products = (await list<Product>("products", s.workspace.id)).filter((p) => p.status === "ready" && p.images.length);
  return <><PageHead title="Nouveau personnage" text="Créez son image gratuitement avec Nano Banana dans l'application Gemini, puis réutilisez-le dans toutes vos vidéos." />
    <FreeCharacter voices={voices.filter((v) => v.provider === "libre")} products={products.map((p) => ({ id: p.id, name: p.name, image: p.images[0]! }))} /></>;
}
