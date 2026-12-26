import type { Metadata } from "next";
import { Trash } from "@phosphor-icons/react/dist/ssr";
import { ActButton, AutoRefresh } from "@/components/client";
import { ButtonLink, Empty, media, PageHead, Shot, Status } from "@/components/ui";
import type { Character } from "@/core/types";
import { deleteItem, retryItem } from "@/server/actions/library";
import { list, requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Mes personnages" };
export default async function Page() {
  const s = await requireSession(), items = await list<Character>("characters", s.workspace.id);
  return <><AutoRefresh active={items.some((c) => c.status === "pending")} /><PageHead title="Mes personnages" text="Des adultes fictifs. Leur visage et leur tenue servent de référence à chaque vidéo."><ButtonLink kind="primary" href="/app/personnages/nouveau">Créer un personnage</ButtonLink></PageHead>
    {items.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{items.map((c) => (
      <li key={c.id} className="card overflow-hidden"><Shot path={c.portrait_path} alt={`Portrait de ${c.name}`} ratio="4/5" working={c.status === "pending"} />
        <div className="space-y-3 p-4"><div className="flex items-baseline justify-between gap-2"><h2 className="truncate text-[17px]">{c.name}{c.attributes.age ? `, ${c.attributes.age} ans` : ""}</h2>{c.status !== "ready" && <Status value={c.status} />}</div><p className="text-[14px] text-mute">Voix {c.voice.name}{c.sandbox && " · personnage factice"}{c.attributes.origin === "ia" && " · image créée par IA"}</p>{c.error && <p className="text-[14px] text-bad">{c.error}</p>}
          <div className="flex flex-wrap items-start gap-2">{c.status === "ready" && <ButtonLink small href={`/app/${c.identity_prompt ? "creer" : "clips"}?personnage=${c.id}`}>Utiliser</ButtonLink>}{c.sheet_path && <a className="inline-flex h-8 items-center px-2 text-[13.5px] text-mute hover:text-fg" href={media(c.sheet_path)} target="_blank" rel="noreferrer">Voir la planche</a>}{c.status === "failed" && <ActButton small action={retryItem.bind(null, "character", c.id)}>Réessayer</ActButton>}{c.status !== "pending" && <ActButton small kind="quiet" confirm="Confirmer" aria-label={`Supprimer ${c.name}`} action={deleteItem.bind(null, "character", c.id)}><Trash size={16} /></ActButton>}</div></div></li>
    ))}</ul> : <Empty title="Créez votre premier personnage" text="Choisissez son apparence, sa personnalité et sa voix. Il devient le visage récurrent de votre marque."><ButtonLink kind="primary" href="/app/personnages/nouveau">Créer un personnage</ButtonLink></Empty>}</>;
}
