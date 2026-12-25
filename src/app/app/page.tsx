import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/client";
import { ProjectGrid } from "@/components/project-grid";
import { ButtonLink, cx, isWorking, Notice, PageHead } from "@/components/ui";
import { admin } from "@/core/db";
import { capabilities } from "@/core/providers";
import type { Project } from "@/core/types";
import { covers } from "@/server/queries";
import { list, requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Tableau de bord" };

export default async function Page() {
  const s = await requireSession(), ws = s.workspace.id, caps = capabilities();
  const count = async (t: string) => (await admin().from(t).select("id", { count: "exact", head: true }).eq("workspace_id", ws)).count ?? 0;
  const [projects, products, characters] = await Promise.all([list<Project>("projects", ws, 8), count("products"), count("characters")]);
  const steps = [
    { done: products > 0, label: "Importer un produit", text: "Un lien Shopify suffit.", href: "/app/produits/nouveau" },
    ...(caps.ready ? [
      { done: characters > 0, label: "Créer un personnage", text: "Il sera réutilisable dans toutes vos vidéos.", href: "/app/personnages/nouveau" },
      { done: projects.length > 0, label: "Générer une première vidéo", text: "Vous validez les images avant l'animation.", href: "/app/creer" },
    ] : [{ done: projects.length > 0, label: "Créer une première vidéo", text: "Avec les photos du produit ou vos propres clips.", href: "/app/clips" }]),
  ];
  return (
    <>
      <AutoRefresh active={projects.some((p) => isWorking(p.status))} />
      <PageHead title={s.fullName ? `Bonjour ${s.fullName.split(" ")[0]}` : "Tableau de bord"}>{caps.ready && <ButtonLink href="/app/clips">Monter mes clips</ButtonLink>}<ButtonLink kind="primary" href={caps.ready ? "/app/creer" : "/app/clips"}>Créer une vidéo</ButtonLink></PageHead>
      {!caps.ready && s.isAdmin && <Notice className="mb-7">Vos vidéos se créent gratuitement avec vos photos et vos clips. Les personnages IA, payants, ne sont pas activés : <Link className="underline" href="/app/parametres">voir comment les ajouter</Link>.</Notice>}
      {caps.sandbox && <Notice tone="warn" className="mb-7">Le bac à sable est actif sur cette installation : les médias qu&apos;il produit sont factices.</Notice>}
      {steps.some((x) => !x.done) && (
        <ol className="mb-10 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{steps.map((x, i) => (
          <li key={x.href}><Link href={x.href} className={cx("card block h-full p-4 transition hover:border-line-strong", x.done && "opacity-55")}><span className={cx("text-[13px]", x.done ? "text-good" : "text-mute")}>{x.done ? "Fait" : `Étape ${i + 1}`}</span><span className="mt-1 block text-[16px] font-medium">{x.label}</span><span className="block text-[14px] text-mute">{x.text}</span></Link></li>
        ))}</ol>
      )}
      {projects.length > 0 && <><div className="mb-4 flex items-baseline justify-between"><h2 className="text-[19px]">Dernières vidéos</h2><Link href="/app/projets" className="text-[14px] text-violet-soft hover:underline">Tout voir</Link></div><ProjectGrid projects={projects} covers={await covers(projects)} /></>}
    </>
  );
}
