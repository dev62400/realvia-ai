import type { Metadata } from "next";
import { PageHead } from "@/components/ui";
import { admin } from "@/core/db";
import { capabilities, listVoices } from "@/core/providers";
import { env } from "@/core/env";
import type { BrandKit, Character, Product, Script } from "@/core/types";
import { list, planFor, requireSession } from "@/server/session";
import { ClipStudio } from "./studio";

export const metadata: Metadata = { title: "Monter mes clips" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await requireSession(), q = await searchParams, ws = s.workspace.id;
  const uuid = (x: unknown) => (typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x) ? x : ""), caps = capabilities();
  const id = typeof q.script === "string" && /^[0-9a-f-]{36}$/i.test(q.script) ? q.script : null;
  const [products, characters, brand, script] = await Promise.all([
    list<Product>("products", ws), list<Character>("characters", ws),
    admin().from("brand_kits").select("*").eq("workspace_id", ws).maybeSingle().then((r) => r.data as BrandKit | null),
    id ? admin().from("scripts").select("*").eq("workspace_id", ws).eq("id", id).maybeSingle().then((r) => r.data as Script | null) : null,
  ]);
  const scenes = script?.variants[Number(q.variante) || 0]?.scenes ?? [];
  return <><PageHead title={caps.ready ? "Monter mes clips" : "Créer une vidéo"} text="Partez des photos de votre produit, de vos clips ou d'un personnage. Realvia ajoute le mouvement, la voix, les sous-titres, le prix, le logo et la musique. Gratuit." />
    <ClipStudio products={products.filter((p) => p.status === "ready").map((p) => ({ id: p.id, name: p.name, images: p.images, claims: p.claims, description: p.description }))} plan={planFor(s)} maxMb={env.maxClipMb} characters={characters.filter((c) => c.status === "ready" && c.portrait_path && !c.sandbox).map((c) => ({ id: c.id, name: c.name, image: c.portrait_path!, voice: c.voice, ai: c.attributes.origin !== "reel" }))} voices={(await listVoices()).filter((v) => v.provider === "libre")} banned={brand?.banned_words ?? []}
      script={scenes.map((x) => ({ line: x.line, action: x.action }))} initial={{ character: uuid(q.personnage), product: script?.product_id ?? (uuid(q.produit) || (!caps.ready && products.find((p) => p.status === "ready" && p.images.length)?.id) || ""), language: script?.brief.language ?? "fr" }} /></>;
}
