import type { Metadata } from "next";
import { PageHead } from "@/components/ui";
import { admin } from "@/core/db";
import { capabilities } from "@/core/providers";
import type { Product, Script } from "@/core/types";
import { list, requireSession } from "@/server/session";
import { ScriptStudio } from "./studio";
export const metadata: Metadata = { title: "Générateur de scripts" };
export default async function Page() {
  const s = await requireSession(), caps = capabilities();
  const [products, scripts, brand] = await Promise.all([list<Product>("products", s.workspace.id), list<Script>("scripts", s.workspace.id), admin().from("brand_kits").select("tone").eq("workspace_id", s.workspace.id).maybeSingle()]);
  return <><PageHead title="Générateur de scripts" /><ScriptStudio products={products.filter((p) => p.status === "ready")} scripts={scripts} enabled={caps.text || caps.sandbox} tone={brand.data?.tone ?? "naturel"} /></>;
}
