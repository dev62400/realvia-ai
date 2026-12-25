import type { Metadata } from "next";
import { PageHead } from "@/components/ui";
import { admin } from "@/core/db";
import { env } from "@/core/env";
import type { BrandKit, Product, Script } from "@/core/types";
import { list, planFor, requireSession } from "@/server/session";
import { ClipStudio } from "./studio";

export const metadata: Metadata = { title: "Monter mes clips" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await requireSession(), q = await searchParams, ws = s.workspace.id;
  const id = typeof q.script === "string" && /^[0-9a-f-]{36}$/i.test(q.script) ? q.script : null;
  const [products, brand, script] = await Promise.all([
    list<Product>("products", ws),
    admin().from("brand_kits").select("*").eq("workspace_id", ws).maybeSingle().then((r) => r.data as BrandKit | null),
    id ? admin().from("scripts").select("*").eq("workspace_id", ws).eq("id", id).maybeSingle().then((r) => r.data as Script | null) : null,
  ]);
  const scenes = script?.variants[Number(q.variante) || 0]?.scenes ?? [];
  return <><PageHead title="Monter mes clips" text="Filmez avec votre téléphone, Realvia ajoute les sous-titres, le prix, le logo et la musique. Sans crédit ni moteur IA." />
    <ClipStudio products={products.map((p) => ({ id: p.id, name: p.name }))} plan={planFor(s)} maxMb={env.maxClipMb} banned={brand?.banned_words ?? []}
      script={scenes.map((x) => ({ line: x.line, action: x.action }))} initial={{ product: script?.product_id ?? "", language: script?.brief.language ?? "fr" }} /></>;
}
