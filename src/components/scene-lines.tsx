"use client";
import { Plus, Trash } from "@phosphor-icons/react";
import { checkText } from "@/core/compliance";
import { speechSeconds } from "@/core/pricing";
import type { SceneInput } from "@/core/schemas";
import { Button, cx } from "./ui";

export const BLANK: SceneInput = { kind: "talking", line: "", action: "Le personnage présente le produit à hauteur du visage", shot: "Plan buste", seconds: 4 };

export function SceneLines({ scenes, onChange, target, banned }: { scenes: SceneInput[]; onChange: (s: SceneInput[]) => void; target?: number; banned?: string[] }) {
  const set = (i: number, p: Partial<SceneInput>) => onChange(scenes.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const total = scenes.reduce((n, s) => n + (s.line.trim() ? Math.max(3, speechSeconds(s.line) + 0.4) : s.seconds), 0);
  return (
    <div>
      <ol className="space-y-3">
        {scenes.map((s, i) => {
          const issues = checkText(s.line, banned);
          return (
            <li key={i} className="card p-4">
              <div className="mb-3 flex items-center gap-3 text-[14px]">
                <span className="num font-semibold">Scène {i + 1}</span>
                <select aria-label={`Type de la scène ${i + 1}`} className="rounded-md border border-line-strong bg-ink px-2 py-1" value={s.kind} onChange={(e) => set(i, { kind: e.target.value as SceneInput["kind"] })}><option value="talking">Face caméra</option><option value="broll">Plan produit</option></select>
                <span className="num ml-auto text-mute">{s.line.length}/220</span>
                <button type="button" aria-label={`Supprimer la scène ${i + 1}`} disabled={scenes.length < 2} onClick={() => onChange(scenes.filter((_, k) => k !== i))} className="text-mute hover:text-bad disabled:opacity-30"><Trash size={18} /></button>
              </div>
              <textarea aria-label={`Réplique de la scène ${i + 1}`} className="field min-h-16 text-[16px]" maxLength={220} value={s.line} onChange={(e) => set(i, { line: e.target.value })} placeholder={s.kind === "talking" ? "Ce que dit le personnage" : "Voix off (facultative)"} />
              <input aria-label={`Action de la scène ${i + 1}`} className="field mt-2 text-[14px]" maxLength={400} value={s.action} onChange={(e) => set(i, { action: e.target.value })} placeholder="Geste avec le produit" />
              {issues.map((x) => <p key={x.message} className={cx("mt-2 text-[13.5px]", x.level === "block" ? "text-bad" : "text-warn")}>« {x.excerpt} » : {x.message}</p>)}
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex items-center justify-between">
        <Button small disabled={scenes.length >= 12} onClick={() => onChange([...scenes, { ...BLANK, kind: "broll" }])}><Plus /> Ajouter une scène</Button>
        <p className={cx("num text-[14px]", target && total > target * 1.25 ? "text-warn" : "text-mute")}>Durée estimée : {Math.round(total)} s{target ? ` pour ${target} s visées` : ""}</p>
      </div>
    </div>
  );
}
