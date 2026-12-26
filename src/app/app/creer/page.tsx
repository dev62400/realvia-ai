import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { admin } from "@/core/db";
import { capabilities, listVoices } from "@/core/providers";
import type { BrandKit, Character, Product, Script } from "@/core/types";
import { list, planFor, requireSession } from "@/server/session";
import { Wizard } from "./wizard";

export const metadata: Metadata = { title: "Créer une vidéo" };
const uuid = (x: unknown) => (typeof x === "string" && /^[0-9a-f-]{36}$/i.test(x) ? x : undefined);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const s = await requireSession(), q = await searchParams, ws = s.workspace;
  // Sans moteur IA, la création par personnage est une impasse : on ouvre la version gratuite, avec le même produit.
  if (!capabilities().ready) redirect(`/app/clips?${new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string"))}`);
  const [products, characters, voices, brand, script] = await Promise.all([
    list<Product>("products", ws.id), list<Character>("characters", ws.id), listVoices(),
    admin().from("brand_kits").select("*").eq("workspace_id", ws.id).maybeSingle().then((r) => r.data as BrandKit | null),
    uuid(q.script) ? admin().from("scripts").select("*").eq("workspace_id", ws.id).eq("id", uuid(q.script)!).maybeSingle().then((r) => r.data as Script | null) : null,
  ]);
  const v = script?.variants[Number(q.variante) || 0];
  return <Wizard products={products} characters={characters.filter((c) => c.identity_prompt)} voices={voices} caps={capabilities()} plan={planFor(s)} credits={s.isAdmin ? Number.MAX_SAFE_INTEGER : ws.credits} banned={brand?.banned_words ?? []} tone={brand?.tone ?? "naturel"}
    initial={{ product: script?.product_id ?? uuid(q.produit), character: uuid(q.personnage), scenes: v?.scenes.map((x) => ({ ...x, line: x.line.slice(0, 220) })), brief: script?.brief }} />;
}
