import type { Metadata } from "next";
import { NewCharacter } from "@/components/create-pages";
import { PageHead } from "@/components/ui";
import { listVoices } from "@/core/providers";
import { requireSession } from "@/server/session";
export const metadata: Metadata = { title: "Nouveau personnage" };
export default async function Page() { await requireSession(); return <><PageHead title="Nouveau personnage" /><NewCharacter voices={await listVoices()} /></>; }
