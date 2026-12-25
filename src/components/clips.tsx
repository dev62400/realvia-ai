"use client";
import { useState } from "react";
import type { Scene } from "@/core/types";
import { putClip, type ClipRights } from "@/server/actions/projects";
import { Chips, Drop, useAct, type Uploaded } from "./client";
import { Button, Notice } from "./ui";

export const NO_RIGHTS: ClipRights = { rights: false, origin: "" };
export const complete = (d: ClipRights) => d.rights && !!d.origin;

/** Déclaration obligatoire : elle décide de la mention IA et engage l'utilisateur sur les droits. */
export function RightsForm({ value: d, onChange }: { value: ClipRights; onChange: (d: ClipRights) => void }) {
  return (
    <div className="space-y-4">
      <Chips label="Origine des clips" value={d.origin} options={[{ id: "reel", label: "Filmés pour de vrai" }, { id: "ia", label: "Créés ou modifiés avec une IA" }]} onChange={(origin) => onChange({ ...d, origin })} />
      {d.origin === "ia" && <p className="text-[13.5px] text-mute">La mention « Vidéo générée par IA » sera affichée sur la vidéo.</p>}
      <label className="flex items-start gap-3 text-[14px]"><input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-violet" checked={d.rights} onChange={(e) => onChange({ ...d, rights: e.target.checked })} /><span>J&apos;ai les droits sur ces clips, les personnes filmées acceptent d&apos;apparaître dans une publicité, et aucun témoignage n&apos;est inventé.</span></label>
    </div>
  );
}

/** Ajoute un clip à une vidéo existante, ou remplace une de ses scènes. */
export function ClipSlot({ projectId, scene, onDone }: { projectId: string; scene?: Scene; onDone: () => void }) {
  const [d, setD] = useState<ClipRights>(NO_RIGHTS), [clip, setClip] = useState<Uploaded | null>(null);
  const { pending, error, run } = useAct();
  return (
    <div className="space-y-4 rounded-[10px] border border-line-strong p-4">
      {clip ? <p className="flex items-center justify-between gap-3 rounded-lg bg-raised px-3 py-2 text-[14px]"><span className="truncate">{clip.name}</span><button type="button" className="shrink-0 text-mute hover:text-fg" onClick={() => setClip(null)}>Retirer</button></p>
        : <Drop kind="video" onDone={(f) => setClip(f[0] ?? null)}>Déposez un clip MP4, MOV ou WebM, 60 secondes et 150 Mo au maximum</Drop>}
      <RightsForm value={d} onChange={setD} />
      {error && <Notice tone="bad">{error}</Notice>}
      <div className="flex gap-2">
        <Button small kind="solid" disabled={!clip || !complete(d) || pending} onClick={() => run(() => putClip(projectId, scene?.id ?? null, { path: clip!.path, line: scene?.line ?? "", sound: true }, d), onDone)}>{pending ? "Un instant…" : scene ? "Remplacer la scène" : "Ajouter le clip"}</Button>
        <Button small kind="quiet" onClick={onDone}>Annuler</Button>
      </div>
    </div>
  );
}
