import type { Metadata } from "next";
import { AutoRefresh } from "@/components/client";
import { ProjectGrid } from "@/components/project-grid";
import { ButtonLink, Empty, isWorking, PageHead } from "@/components/ui";
import type { Project } from "@/core/types";
import { covers } from "@/server/queries";
import { list, requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Mes projets" };
export default async function Page() {
  const s = await requireSession(), projects = await list<Project>("projects", s.workspace.id);
  return <><AutoRefresh active={projects.some((p) => isWorking(p.status))} /><PageHead title="Mes projets"><ButtonLink kind="primary" href="/app/creer">Créer une vidéo</ButtonLink></PageHead>
    {projects.length ? <ProjectGrid projects={projects} covers={await covers(projects)} /> : <Empty title="Aucune vidéo pour l'instant" text="Choisissez un produit et un personnage : le storyboard est prêt en quelques minutes."><ButtonLink kind="primary" href="/app/creer">Créer une vidéo</ButtonLink></Empty>}</>;
}
