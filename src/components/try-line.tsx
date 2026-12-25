"use client";
import { useEffect, useMemo, useState } from "react";
import { checkText } from "@/core/compliance";
import { speechSeconds } from "@/core/pricing";
import { cx } from "./ui";

const FORMATS = ["9:16", "4:5", "1:1", "16:9"] as const;
const LOOKS = [["impact", "Impact"], ["pilule", "Pilule"], ["sobre", "Sobre"]] as const;
const SAMPLES = ["Trois gestes, et votre peau respire toute la journée.", "Je l'ai testé pendant un mois, ma peau a changé !", "Recommandé par les dermatologues du monde entier."];

/** Démonstration de la page d'accueil : mêmes règles et mêmes styles de sous-titres que l'éditeur. */
export function TryLine() {
  const [line, setLine] = useState(SAMPLES[0]!), [format, setFormat] = useState<(typeof FORMATS)[number]>("9:16"), [look, setLook] = useState<(typeof LOOKS)[number][0]>("impact"), [at, setAt] = useState(0);
  const words = useMemo(() => line.trim().split(/\s+/).filter(Boolean), [line]);
  const issue = checkText(line)[0], sec = Math.max(1, speechSeconds(line));
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setAt((n) => n + 1), 330);
    return () => clearInterval(t);
  }, []);
  const n = words.length ? at % (words.length + 3) : 0, cur = Math.min(n, words.length - 1), from = Math.floor(cur / 3) * 3, group = words.slice(from, from + 3), blocked = issue?.level === "block";
  return (
    <div className="grid items-center gap-7 sm:grid-cols-[minmax(0,1fr)_minmax(0,300px)] lg:gap-10">
      <div className="order-2 sm:order-1">
        <label htmlFor="essai" className="text-[14px] font-medium text-soft">Écrivez une réplique</label>
        <textarea id="essai" className="field mt-1.5 min-h-24 text-[17px]" maxLength={140} value={line} onChange={(e) => { setLine(e.target.value); setAt(0); }} />
        <p className={cx("mt-2 min-h-11 text-[14px]", blocked ? "text-bad" : issue ? "text-warn" : "text-mute")} aria-live="polite">{issue ? <>« {issue.excerpt} » : {issue.message}</> : words.length ? `Environ ${Math.round(sec)} s de parole. Rien à signaler.` : "La réplique est vide."}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{["Un argument", "Un faux témoignage", "Une fausse caution"].map((l, i) => <button key={l} type="button" onClick={() => { setLine(SAMPLES[i]!); setAt(0); }} className={cx("rounded-lg border px-3 py-1.5 text-[14px] transition", line === SAMPLES[i] ? "border-violet bg-violet/16" : "border-line-strong text-soft hover:text-fg")}>{l}</button>)}</div>
        <div className="mt-6 flex flex-wrap gap-x-8 gap-y-4">
          <Seg label="Sous-titres" value={look} set={setLook} items={LOOKS} /><Seg label="Format" value={format} set={setFormat} items={FORMATS.map((f) => [f, f] as const)} />
        </div>
      </div>
      <div className="order-1 grid h-[430px] place-items-center sm:order-2 sm:h-[520px]">
        <div className="relative overflow-hidden rounded-[24px] border border-line-strong shadow-[0_40px_120px_-30px_#5b35ff88] transition-[width,height] duration-500 ease-(--ease-out-soft)" style={{ width: { "9:16": "min(100%, 270px)", "4:5": "min(100%, 300px)", "1:1": "min(100%, 300px)", "16:9": "min(100%, 300px)" }[format], aspectRatio: format.replace(":", "/"), background: "radial-gradient(90% 60% at 62% 34%, #6d4bd8 0%, #35257a 38%, #17122f 72%, #0d0b18 100%)" }}>
          <Bottle />
          <div className="absolute inset-0 bg-linear-to-t from-black/60 via-transparent to-black/20" />
          <span className="absolute top-3.5 left-4 text-[11px] text-white/85">Vidéo générée par IA</span>
          <p aria-hidden className={cx("absolute inset-x-3 bottom-[15%] flex flex-wrap justify-center gap-x-[0.28em] text-center text-[24px] leading-[1.15]", look === "sobre" ? "text-[19px] font-medium" : "font-extrabold", blocked && "opacity-35")}>
            {group.map((w, i) => { const on = from + i === cur; return <span key={from + i} className={cx("transition-transform duration-150", look !== "sobre" && "[text-shadow:0_2px_10px_#000a]", look === "impact" && "uppercase", look === "impact" && on && "scale-108 text-[#c9b6ff]", look === "pilule" && "rounded-lg px-1.5", look === "pilule" && on && "bg-violet")}>{w}</span>; })}
          </p>
          {blocked && <p className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-xl bg-black/75 px-4 py-3 text-center text-[14px] text-white">Génération bloquée, aucun crédit débité</p>}
        </div>
      </div>
    </div>
  );
}
function Seg<T extends string>({ label, value, set, items }: { label: string; value: T; set: (v: T) => void; items: readonly (readonly [T, string])[] }) {
  return <fieldset><legend className="mb-1.5 text-[14px] font-medium text-soft">{label}</legend><div className="inline-flex rounded-[10px] border border-line-strong p-0.5">{items.map(([id, l]) => <label key={id} className={cx("num cursor-pointer rounded-lg px-3 py-1 text-[14px] transition has-focus-visible:outline-2 has-focus-visible:outline-violet-soft", value === id ? "bg-raised text-fg" : "text-mute hover:text-fg")}><input type="radio" className="sr-only" name={`essai-${label}`} checked={value === id} onChange={() => set(id)} />{l}</label>)}</div></fieldset>;
}
function Bottle() {
  return (
    <svg viewBox="0 0 200 260" className="absolute inset-x-0 top-[9%] mx-auto h-[66%]" aria-hidden>
      <defs>
        <linearGradient id="gl" x1="0" x2="1"><stop stopColor="#241a4d" /><stop offset=".16" stopColor="#b7a4f5" /><stop offset=".3" stopColor="#7456cf" /><stop offset=".68" stopColor="#4a339c" /><stop offset=".88" stopColor="#9a84ea" /><stop offset="1" stopColor="#1d143f" /></linearGradient>
        <linearGradient id="cp" x1="0" x2="1"><stop stopColor="#15131c" /><stop offset=".2" stopColor="#77738a" /><stop offset=".36" stopColor="#2b2836" /><stop offset=".85" stopColor="#4a4659" /><stop offset="1" stopColor="#0f0d15" /></linearGradient>
        <radialGradient id="sh"><stop stopColor="#05040a" stopOpacity=".85" /><stop offset="1" stopColor="#05040a" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="100" cy="240" rx="84" ry="13" fill="url(#sh)" />
      <rect x="80" y="20" width="40" height="50" rx="5" fill="url(#cp)" /><rect x="76" y="66" width="48" height="13" rx="3" fill="url(#cp)" />
      <path d="M62 104c0-16 12-25 24-25h28c12 0 24 9 24 25v122c0 8-6 14-14 14H76c-8 0-14-6-14-14Z" fill="url(#gl)" />
      <rect x="62" y="132" width="76" height="66" fill="#f3effb" opacity=".93" /><rect x="62" y="132" width="12" height="66" fill="#000" opacity=".16" /><rect x="124" y="132" width="14" height="66" fill="#000" opacity=".2" />
      <path d="M82 152h36M82 163h24M82 180h14" stroke="#2a2050" strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  );
}
