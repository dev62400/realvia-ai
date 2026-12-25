"use client";
import { X } from "@phosphor-icons/react";
import { useState } from "react";
import { createProduct } from "@/server/actions/library";
import { Drop, useAct, type Uploaded } from "./client";
import { Button, cx, Field, Notice } from "./ui";

export function ProductForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [mode, setMode] = useState<"lien" | "fichiers">("lien");
  const [url, setUrl] = useState(""), [name, setName] = useState(""), [description, setDescription] = useState(""), [price, setPrice] = useState("");
  const [images, setImages] = useState<Uploaded[]>([]), [video, setVideo] = useState<Uploaded | null>(null);
  const { pending, error, run } = useAct();
  const send = () => run(() => createProduct({ url: mode === "lien" ? url : "", name, description, price, images: images.map((i) => i.path), video: video?.path ?? null }), (d) => onCreated(d.id));

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <div className="inline-flex rounded-[10px] bg-raised p-1 text-[14px]" role="group" aria-label="Source du produit">
        {([["lien", "Lien Shopify"], ["fichiers", "Photos ou vidéo"]] as const).map(([id, l]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)} className={cx("rounded-[7px] px-3.5 py-1.5 transition", mode === id ? "bg-ink text-fg" : "text-mute hover:text-fg")}>{l}</button>)}
      </div>
      {mode === "lien" ? (
        <Field label="Lien de la fiche produit" hint="Le nom, le prix, la description et les photos sont récupérés automatiquement."><input className="field" type="text" inputMode="url" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://votre-boutique.com/products/…" /></Field>
      ) : (
        <>
          <div>
            <Drop kind="image" multiple onDone={(f) => setImages((x) => [...x, ...f].slice(0, 6))}>Déposez jusqu&apos;à 6 photos : face, dos, étiquette, produit ouvert</Drop>
            {images.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{images.map((i) => (
              <li key={i.path} className="relative"><img src={i.preview} alt={i.name} className="size-20 rounded-lg object-cover" /><button type="button" aria-label={`Retirer ${i.name}`} onClick={() => setImages((x) => x.filter((y) => y !== i))} className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-fg text-ink"><X weight="bold" size={12} /></button></li>
            ))}</ul>}
          </div>
          {video ? <p className="flex items-center justify-between rounded-lg bg-raised px-3 py-2 text-[14px]"><span className="truncate">{video.name}</span><button type="button" className="text-mute hover:text-fg" onClick={() => setVideo(null)}>Retirer</button></p>
            : <Drop kind="video" onDone={(f) => setVideo(f[0] ?? null)}>Ajouter une vidéo du produit (facultatif)</Drop>}
          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <Field label="Nom du produit"><input className="field" required value={name} maxLength={160} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Prix en €"><input className="field" value={price} maxLength={20} inputMode="decimal" onChange={(e) => setPrice(e.target.value)} placeholder="29,90" /></Field>
          </div>
          <Field label="Description commerciale" hint="Seuls les avantages écrits ici ou visibles sur l'emballage seront utilisés dans les scripts."><textarea className="field min-h-28" value={description} maxLength={6000} onChange={(e) => setDescription(e.target.value)} /></Field>
        </>
      )}
      {error && <Notice tone="bad">{error}</Notice>}
      <Button kind="primary" type="submit" disabled={pending}>{pending ? "Import en cours…" : "Importer le produit"}</Button>
    </form>
  );
}
