import Link from "next/link";
import type { Project } from "@/core/types";
import { date, isWorking, Shot, Status } from "./ui";

export function ProjectGrid({ projects, covers }: { projects: Project[]; covers: Record<string, string | null> }) {
  return (
    <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
      {projects.map((p) => (
        <li key={p.id}><Link href={`/app/projets/${p.id}`} className="card block overflow-hidden transition hover:border-line-strong">
          <Shot path={p.poster_path ?? covers[p.id]} alt="" ratio="4/5" working={isWorking(p.status)} />
          <div className="p-3.5"><h2 className="truncate text-[15.5px]">{p.title}</h2><p className="mt-1 flex items-center justify-between gap-2"><Status value={p.status} /><span className="hidden text-[13px] text-mute sm:block">{date(p.created_at)}</span></p></div>
        </Link></li>
      ))}
    </ul>
  );
}
