import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/client";
import { ButtonLink, Empty, PageHead, Shot, Status } from "@/components/ui";
import { formatPrice } from "@/core/shopify";
import type { Product } from "@/core/types";
import { list, requireSession } from "@/server/session";
export const metadata: Metadata = { title: "Mes produits" };
export default async function Page() {
  const s = await requireSession(), items = await list<Product>("products", s.workspace.id);
  return <><AutoRefresh active={items.some((p) => p.status === "pending")} /><PageHead title="Mes produits"><ButtonLink kind="primary" href="/app/produits/nouveau">Importer un produit</ButtonLink></PageHead>
    {items.length ? <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">{items.map((p) => <li key={p.id}><Link href={`/app/produits/${p.id}`} className="card block overflow-hidden transition hover:border-line-strong"><Shot path={p.images[0]} alt="" ratio="1/1" working={p.status === "pending"} /><div className="p-3.5"><h2 className="truncate text-[15.5px]">{p.name}</h2><p className="mt-0.5 flex justify-between gap-2 text-[14px] text-mute"><span>{formatPrice(p.price, p.currency)}</span>{p.status !== "ready" && <Status value={p.status} />}</p></div></Link></li>)}</ul>
      : <Empty title="Importez votre premier produit" text="Collez le lien d'une fiche Shopify, ou ajoutez vos propres photos."><ButtonLink kind="primary" href="/app/produits/nouveau">Importer un produit</ButtonLink></Empty>}</>;
}
