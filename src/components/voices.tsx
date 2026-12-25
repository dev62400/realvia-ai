"use client";
import { Pause, Play } from "@phosphor-icons/react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { VoiceOption } from "@/core/providers";
import type { Voice } from "@/core/schemas";
import { previewVoice } from "@/server/actions/library";
import { useAct } from "./client";
import { cx, Notice } from "./ui";

const PROVIDER = { elevenlabs: "ElevenLabs", google: "Google", libre: "", sandbox: "Bac à sable" };

export function VoicePicker({ voices, value, onChange, lang = "fr", gender = "" }: { voices: VoiceOption[]; value: Voice | null; onChange: (v: Voice) => void; lang?: string; gender?: string }) {
  const [filter, setFilter] = useState(gender);
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const { pending, error, run } = useAct();
  useEffect(() => setFilter(gender), [gender]);
  useEffect(() => () => audio.current?.pause(), []);
  const shown = useMemo(() => voices.filter((v) => !filter || !v.gender || v.gender === filter), [voices, filter]);

  const play = (v: VoiceOption) => {
    audio.current?.pause();
    if (playing === v.id) return setPlaying(null);
    const start = (src: string) => { const a = new Audio(src); audio.current = a; a.onended = () => setPlaying(null); setPlaying(v.id); a.play().catch(() => setPlaying(null)); };
    if (v.previewUrl) return start(v.previewUrl);
    run(() => previewVoice({ provider: v.provider, id: v.id, name: v.name }, lang), (d) => start(d.src));
  };
  if (!voices.length) return <Notice tone="warn">Aucun fournisseur de voix n&apos;est configuré.</Notice>;
  return (
    <div>
      <div className="mb-3 flex gap-1.5 text-[14px]" role="group" aria-label="Filtrer les voix">
        {[["", "Toutes"], ["femme", "Femmes"], ["homme", "Hommes"]].map(([id, l]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id!)} className={cx("rounded-lg px-3 py-1.5", filter === id ? "bg-raised text-fg" : "text-mute hover:text-fg")}>{l}</button>)}
      </div>
      <ul className="grid max-h-[340px] gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {shown.map((v) => {
          const on = value?.id === v.id && value.provider === v.provider;
          return (
            <li key={v.provider + v.id} className={cx("flex items-center gap-2 rounded-[10px] border p-2 transition", on ? "border-violet bg-violet/12" : "border-line hover:border-line-strong")}>
              <button type="button" disabled={pending} onClick={() => play(v)} aria-label={`${playing === v.id ? "Arrêter" : "Écouter"} ${v.name}`} className="grid size-9 shrink-0 place-items-center rounded-full bg-raised hover:bg-line disabled:opacity-50">{playing === v.id ? <Pause weight="fill" /> : <Play weight="fill" />}</button>
              <button type="button" aria-pressed={on} onClick={() => onChange({ provider: v.provider, id: v.id, name: v.name })} className="min-w-0 flex-1 text-left">
                <span className="block truncate font-medium">{v.name}</span>
                <span className="block truncate text-[13px] text-mute">{[v.description, PROVIDER[v.provider]].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {error && <Notice tone="bad" className="mt-3">{error}</Notice>}
    </div>
  );
}
