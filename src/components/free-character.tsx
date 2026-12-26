"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { VoiceOption } from "@/core/providers";
import type { Voice } from "@/core/schemas";
import { createFreeCharacter } from "@/server/actions/library";
import { Chips, Drop, upload, useAct, type Uploaded } from "./client";
import { Button, Field, media, Notice } from "./ui";
import { VoicePicker } from "./voices";

const o = <T extends string>(id: T, label: string, text: string) => ({ id, label, text });
const WHO = [o("femme", "Femme", "une femme"), o("homme", "Homme", "un homme")];
const AGE = [o("25", "25 ans", "d'environ 25 ans"), o("35", "35 ans", "d'environ 35 ans"), o("50", "50 ans", "d'environ 50 ans"), o("65", "65 ans", "d'environ 65 ans")];
const LOOK = [o("naturel", "Naturel", "tenue simple et naturelle"), o("chic", "Chic", "tenue élégante"), o("sport", "Sportif", "tenue de sport"), o("pro", "Professionnel", "tenue professionnelle sobre")];
const PLACE = [o("salon", "Salon", "dans un salon lumineux"), o("cuisine", "Cuisine", "dans une cuisine moderne"), o("bain", "Salle de bain", "dans une salle de bain claire"), o("bureau", "Bureau", "dans un bureau"), o("rue", "Rue", "dans une rue ensoleillée")];
const pick = (l: { id: string; text: string }[], id: string) => l.find((x) => x.id === id)!.text;

/** Personnage sans moteur payant : Realvia écrit la demande, l'utilisateur crée l'image dans l'application Gemini et la rapporte ici. */
export function FreeCharacter({ voices, products }: { voices: VoiceOption[]; products: { id: string; name: string; image: string }[] }) {
  const router = useRouter(), { pending, error, run } = useAct();
  const [who, setWho] = useState("femme"), [age, setAge] = useState("35"), [look, setLook] = useState("naturel"), [place, setPlace] = useState("salon"), [productId, setProduct] = useState(products[0]?.id ?? "");
  const [image, setImage] = useState<Uploaded | null>(null), [pasting, setPasting] = useState(false), [pasteError, setPasteError] = useState(""), [copied, setCopied] = useState(false);
  const [name, setName] = useState(""), [origin, setOrigin] = useState<"" | "ia" | "reel">("ia"), [rights, setRights] = useState(false);
  const usual = voices.find((v) => v.gender === who) ?? voices[0], [chosen, setVoice] = useState<Voice | null>(null);
  const voice = chosen ?? (usual ? { provider: usual.provider, id: usual.id, name: usual.name } : null), product = products.find((p) => p.id === productId);
  const prompt = `Photo réaliste au format vertical 9:16, comme prise au téléphone : ${pick(WHO, who)} ${pick(AGE, age)}, sourire naturel, regard vers l'objectif, ${pick(LOOK, look)}, ${pick(PLACE, place)}, cadrage à la taille, lumière du jour, peau naturelle. ${product ? "Cette personne tient dans ses mains le produit de la photo jointe, sans changer sa forme, ses couleurs ni son étiquette." : "Mains visibles, comme si cette personne présentait quelque chose."} Personne fictive, qui ne ressemble à aucune célébrité. Aucun texte ajouté, aucun logo ajouté.`;

  // Ctrl + V n'importe où sur la page : plus rapide que d'enregistrer puis de chercher le fichier.
  useEffect(() => {
    const paste = async (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/"));
      if (!f) return;
      e.preventDefault(); setPasting(true); setPasteError("");
      const r = await upload("image", f); setPasting(false);
      if (r.ok) setImage(r.data); else setPasteError(r.error);
    };
    window.addEventListener("paste", paste);
    return () => window.removeEventListener("paste", paste);
  }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(prompt); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { setCopied(false); } };

  return (
    <ol className="max-w-3xl space-y-10">
      <li className="space-y-5"><h2 className="text-[19px]">1. Décrivez le personnage</h2>
        <div className="flex flex-wrap gap-x-10 gap-y-5"><Chips label="Personne" value={who} options={WHO} onChange={setWho} /><Chips label="Âge" value={age} options={AGE} onChange={setAge} /><Chips label="Style" value={look} options={LOOK} onChange={setLook} /><Chips label="Lieu" value={place} options={PLACE} onChange={setPlace} /></div>
        {products.length > 0 && <Field label="Produit tenu en main"><select className="field" value={productId} onChange={(e) => setProduct(e.target.value)}><option value="">Aucun</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
      </li>
      <li className="space-y-4"><h2 className="text-[19px]">2. Créez l&apos;image dans Gemini, gratuitement</h2>
        <p className="text-soft">L&apos;application Gemini de Google contient Nano Banana et offre un nombre limité d&apos;images. Collez-y cette demande{product ? ", avec la photo du produit" : ""}.</p>
        <textarea aria-label="Demande à coller dans Gemini" readOnly value={prompt} rows={6} className="field text-[14.5px]" onFocus={(e) => e.currentTarget.select()} />
        <div className="flex flex-wrap gap-2"><Button kind="primary" onClick={() => void copy()}>{copied ? "Copié" : "Copier la demande"}</Button>
          {product && <a className="inline-flex h-10 items-center rounded-[10px] border border-line-strong px-4 text-[14.5px] font-medium hover:bg-raised" href={media(product.image, "produit.jpg")}>Télécharger la photo du produit</a>}
          <a className="inline-flex h-10 items-center rounded-[10px] border border-line-strong px-4 text-[14.5px] font-medium hover:bg-raised" href="https://gemini.google.com/app" target="_blank" rel="noreferrer">Ouvrir Gemini</a></div>
      </li>
      <li className="space-y-4"><h2 className="text-[19px]">3. Rapportez l&apos;image ici</h2>
        {image ? <div className="flex items-start gap-4"><img src={image.preview} alt="Aperçu du personnage" className="w-40 rounded-lg bg-raised" /><Button small kind="quiet" onClick={() => setImage(null)}>Changer l&apos;image</Button></div>
          : <Drop kind="image" onDone={(f) => setImage(f[0] ?? null)}>{pasting ? "Envoi en cours…" : "Copiez l'image dans Gemini puis faites Ctrl + V ici, ou déposez le fichier"}</Drop>}
        {pasteError && <Notice tone="bad">{pasteError}</Notice>}
        {image && product && <p className="text-[14px] text-mute">Vérifiez l&apos;emballage, l&apos;étiquette et les mains. Si le produit est déformé, redemandez une image : une publicité doit montrer le vrai produit.</p>}
      </li>
      {image && <li className="space-y-6"><h2 className="text-[19px]">4. Donnez-lui un nom et une voix</h2>
        <Field label="Prénom"><input className="field max-w-sm" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Léa" /></Field>
        {voices.length > 0 && <VoicePicker voices={voices} value={voice} onChange={setVoice} gender={who} />}
        <Chips label="Cette image" value={origin} options={[{ id: "ia", label: "Créée avec une IA" }, { id: "reel", label: "Vraie photo" }]} onChange={setOrigin} />
        <label className="flex items-start gap-3 text-[14px]"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-violet" checked={rights} onChange={(e) => setRights(e.target.checked)} /><span>{origin === "reel" ? "Cette personne est majeure et accepte d'apparaître dans mes publicités." : "Cette personne est fictive, adulte, et n'imite personne de réel."}</span></label>
        {error && <Notice tone="bad">{error}</Notice>}
        <Button kind="primary" disabled={pending || !name.trim() || !voice || !origin || !rights} onClick={() => run(() => createFreeCharacter({ name, path: image.path, voice: voice!, origin: origin as "ia" | "reel", confirmed: rights }), (d) => router.push(`/app/clips?personnage=${d.id}`))}>{pending ? "Enregistrement…" : "Enregistrer et créer une vidéo"}</Button>
      </li>}
    </ol>
  );
}
