import type { Metadata } from "next";
import { NewCharacter } from "@/components/create-pages";
import { ButtonLink, Empty, PageHead } from "@/components/ui";
import { capabilities, listVoices } from "@/core/providers";
import { requireSession } from "@/server/session";
export const metadata: Metadata = { title: "Nouveau personnage" };
export default async function Page() { await requireSession(); if (!capabilities().image) return <><PageHead title="Nouveau personnage" /><Empty title="Les personnages IA ne sont pas activés" text="Ils sont fabriqués par Google ou fal.ai, qui facturent chaque image et chaque vidéo. En attendant, créez vos vidéos gratuitement avec les photos du produit ou vos clips."><ButtonLink kind="primary" href="/app/clips">Créer une vidéo gratuite</ButtonLink></Empty></>; return <><PageHead title="Nouveau personnage" /><NewCharacter voices={await listVoices()} /></>; }
