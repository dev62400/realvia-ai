import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, date, Empty, media, PageHead } from "@/components/ui";
import type { Project } from "@/core/types";
import { list, requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Bibliothèque" };
export default async function Page() {
  const s = await requireSession(), items = (await list<Project>("projects", s.workspace.id)).filter((p) => p.output_path);
  return <><PageHead title="Bibliothèque" text="Vos vidéos montées, prêtes à télécharger et à publier." />
    {items.length ? <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{items.map((p) => (
      <li key={p.id} className="min-w-0"><video src={media(p.output_path)} poster={media(p.poster_path)} controls playsInline preload="none" className="aspect-4/5 w-full rounded-card border border-line bg-black object-contain" />
        <div className="mt-2.5 flex items-start justify-between gap-3"><div className="min-w-0"><Link href={`/app/projets/${p.id}`} className="block truncate font-medium hover:underline">{p.title}</Link><p className="num text-[13px] text-mute">{Number(p.output_duration).toFixed(0)} s · {p.brief.format} · {date(p.created_at)}</p></div><a href={media(p.output_path, `${p.title}.mp4`)} className="shrink-0 text-[14px] text-violet-soft hover:underline">Télécharger</a></div></li>
    ))}</ul> : <Empty title="La bibliothèque est vide" text="Chaque vidéo montée arrive ici automatiquement."><ButtonLink href="/app/creer">Créer une vidéo</ButtonLink></Empty>}</>;
}
