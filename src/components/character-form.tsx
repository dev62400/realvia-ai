"use client";
import { useState } from "react";
import { CHARACTER, MAX_AGE, MIN_AGE } from "@/core/catalog";
import { CHARACTER_CREDITS } from "@/core/pricing";
import type { VoiceOption } from "@/core/providers";
import type { Attributes, Voice } from "@/core/schemas";
import { createCharacter } from "@/server/actions/library";
import { Chips, useAct } from "./client";
import { Button, Field, Notice } from "./ui";
import { VoicePicker } from "./voices";

const START: Attributes = { gender: "femme", age: 29, skin: "medium", build: "moyenne", hairCut: "mi-long", hairColor: "chatain", eyes: "marron", outfit: "casual", accessories: "aucun", makeup: "naturel", personality: "chaleureux", expression: "sourire", accent: "", details: "" };
const GROUPS: { title: string; fields: [keyof typeof CHARACTER, string][] }[] = [
  { title: "Apparence", fields: [["skin", "Peau"], ["build", "Morphologie"], ["hairCut", "Coupe"], ["hairColor", "Couleur des cheveux"], ["eyes", "Yeux"]] },
  { title: "Style", fields: [["outfit", "Tenue"], ["accessories", "Accessoire"], ["makeup", "Maquillage"]] },
  { title: "Présence", fields: [["personality", "Personnalité"], ["expression", "Expression"]] },
];

export function CharacterForm({ voices, onCreated }: { voices: VoiceOption[]; onCreated: (id: string) => void }) {
  const [name, setName] = useState(""), [a, setA] = useState(START), [voice, setVoice] = useState<Voice | null>(null);
  const { pending, error, setError, run } = useAct();
  const set = <K extends keyof Attributes>(k: K, v: Attributes[K]) => setA((x) => ({ ...x, [k]: v }));
  const send = () => { if (!voice) return setError("Choisissez une voix."); run(() => createCharacter({ name, attributes: a, voice }), (d) => onCreated(d.id)); };
  return (
    <form className="space-y-9" onSubmit={(e) => { e.preventDefault(); send(); }}>
      <section className="grid gap-5 sm:grid-cols-2">
        <Field label="Prénom"><input className="field" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Léa" /></Field>
        <Field label={`Âge : ${a.age} ans`} hint="Personnages adultes uniquement."><input type="range" min={MIN_AGE} max={MAX_AGE} value={a.age} onChange={(e) => set("age", Number(e.target.value))} className="mt-2 w-full accent-violet" /></Field>
        <Chips label="Genre" value={a.gender} options={CHARACTER.gender} onChange={(v) => set("gender", v)} />
      </section>
      {GROUPS.map((g) => (
        <section key={g.title}><h2 className="mb-4 text-[18px]">{g.title}</h2><div className="space-y-5">{g.fields.map(([k, l]) => <Chips key={k} label={l} value={a[k] as string} options={CHARACTER[k]} onChange={(v) => set(k, v)} />)}</div></section>
      ))}
      <section>
        <h2 className="mb-4 text-[18px]">Voix</h2>
        <VoicePicker voices={voices} value={voice} onChange={setVoice} gender={a.gender} />
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label="Accent (facultatif)"><input className="field" maxLength={60} value={a.accent} onChange={(e) => set("accent", e.target.value)} placeholder="du Sud, québécois…" /></Field>
          <Field label="Détails (facultatif)" hint="Ne décrivez pas une personne réelle."><input className="field" maxLength={300} value={a.details} onChange={(e) => set("details", e.target.value)} placeholder="taches de rousseur, barbe de trois jours…" /></Field>
        </div>
      </section>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button kind="primary" type="submit" disabled={pending}>{pending ? "Lancement…" : `Créer le personnage (${CHARACTER_CREDITS} crédits)`}</Button>
    </form>
  );
}
