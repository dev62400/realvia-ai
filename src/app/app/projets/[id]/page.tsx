import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead } from "@/components/ui";
import { labelOf, LANGUAGES, STYLES } from "@/core/catalog";
import { admin } from "@/core/db";
import { capabilities, listVoices } from "@/core/providers";
import { settingsSchema } from "@/core/schemas";
import type { Project, Scene } from "@/core/types";
import { own, requireSession } from "@/server/session";
import { Editor } from "./editor";

export const metadata: Metadata = { title: "Éditeur" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession(), { id } = await params;
  const project = await own<Project>("projects", id, s.workspace.id).catch(() => null);
  if (!project) notFound();
  const [scenes, voices, brand] = await Promise.all([
    admin().from("scenes").select("*").eq("project_id", id).order("position").then((r) => (r.data ?? []) as Scene[]), listVoices(),
    admin().from("brand_kits").select("logo_path").eq("workspace_id", s.workspace.id).maybeSingle(),
  ]);
  return <><PageHead title={project.title} text={`${project.engine === "clips" ? "Mes clips" : labelOf(STYLES, project.brief.style)} · ${labelOf(LANGUAGES, project.brief.language)}`} /><Editor project={{ ...project, settings: settingsSchema.parse(project.settings) }} scenes={scenes} voices={voices} hasLogo={!!brand.data?.logo_path} canTranslate={capabilities().text} /></>;
}
