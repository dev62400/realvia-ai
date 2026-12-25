"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActButton, useAct } from "@/components/client";
import { Button, Field, Notice } from "@/components/ui";
import type { Product } from "@/core/types";
import { deleteItem, updateProduct } from "@/server/actions/library";

export function ProductEdit({ p }: { p: Product }) {
  const router = useRouter(), { pending, error, run } = useAct(), [saved, setSaved] = useState(false);
  const [v, setV] = useState({ name: p.name, description: p.description, price: p.price ?? "", compareAt: p.compare_at_price ?? "", claims: p.claims.join("\n") });
  const set = (k: Partial<typeof v>) => { setSaved(false); setV({ ...v, ...k }); };
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); run(() => updateProduct(p.id, { ...v, claims: v.claims.split("\n") }), () => setSaved(true)); }}>
      <Field label="Nom"><input className="field" required maxLength={160} value={v.name} onChange={(e) => set({ name: e.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Prix"><input className="field" maxLength={20} value={v.price} onChange={(e) => set({ price: e.target.value })} /></Field><Field label="Prix barré"><input className="field" maxLength={20} value={v.compareAt} onChange={(e) => set({ compareAt: e.target.value })} /></Field></div>
      <Field label="Avantages vérifiables, un par ligne" hint="Les scripts ne citent que ces faits. Retirez tout ce que vous ne pouvez pas prouver."><textarea className="field min-h-36" value={v.claims} onChange={(e) => set({ claims: e.target.value })} placeholder={"Contenance 500 ml\nInox recyclé"} /></Field>
      <Field label="Description"><textarea className="field min-h-36" maxLength={6000} value={v.description} onChange={(e) => set({ description: e.target.value })} /></Field>
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex flex-wrap items-start justify-between gap-3"><Button kind="primary" type="submit" disabled={pending}>{pending ? "Enregistrement…" : saved ? "Enregistré" : "Enregistrer"}</Button><ActButton kind="danger" confirm="Confirmer la suppression" action={async () => { const r = await deleteItem("product", p.id); if (r.ok) router.push("/app/produits"); return r; }}>Supprimer</ActButton></div>
    </form>
  );
}
