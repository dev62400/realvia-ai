import type { Metadata } from "next";
import { PageHead } from "@/components/ui";
import { admin, ok } from "@/core/db";
import type { BrandKit } from "@/core/types";
import { requireSession } from "@/server/session";
import { BrandForm } from "./form";
export const metadata: Metadata = { title: "Identité de marque" };
export default async function Page() { const s = await requireSession(); const b = ok(await admin().from("brand_kits").select("*").eq("workspace_id", s.workspace.id).single()) as BrandKit; return <><PageHead title="Identité de marque" text="Appliquée aux scripts, aux sous-titres et à l'habillage de vos vidéos." /><BrandForm b={b} /></>; }
