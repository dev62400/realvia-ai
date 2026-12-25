import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ActButton, AutoRefresh } from "@/components/client";
import { ButtonLink, Notice, PageHead, Shot } from "@/components/ui";
import type { Product } from "@/core/types";
import { retryItem } from "@/server/actions/library";
import { own, requireSession } from "@/server/session";
import { ProductEdit } from "./form";
export const metadata: Metadata = { title: "Produit" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession(), p = await own<Product>("products", (await params).id, s.workspace.id).catch(() => null);
  if (!p) notFound();
  return <><AutoRefresh active={p.status === "pending"} /><PageHead title={p.name}>{p.status === "ready" && <ButtonLink kind="primary" href={`/app/creer?produit=${p.id}`}>Créer une vidéo</ButtonLink>}</PageHead>
    {p.status === "pending" && <Notice className="mb-6">Analyse du produit en cours : forme, emballage, inscriptions et avantages.</Notice>}
    {p.status === "failed" && <Notice tone="bad" className="mb-6"><span className="mr-3">{p.error}</span><ActButton small action={retryItem.bind(null, "product", p.id)}>Réessayer</ActButton></Notice>}
    <div className="grid gap-10 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
      <div><Shot path={p.images[0]} alt={p.name} ratio="1/1" fit="contain" className="rounded-card border border-line" working={p.status === "pending"} />{p.images.length > 1 && <ul className="mt-2 grid grid-cols-5 gap-2">{p.images.slice(1).map((i) => <li key={i}><Shot path={i} alt="" ratio="1/1" className="rounded-lg" /></li>)}</ul>}
        {p.analysis && <dl className="mt-6 space-y-3 text-[14px]">{([["Inscriptions reconnues", p.analysis.inscriptions.join(" · ")], ["Couleurs", p.analysis.colors.join(", ")], ["Taille estimée", p.analysis.size_hint], ["Public", p.analysis.audience]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-mute">{k}</dt><dd>{v}</dd></div>)}</dl>}</div>
      {p.status !== "pending" && <ProductEdit key={p.status} p={p} />}
    </div></>;
}
