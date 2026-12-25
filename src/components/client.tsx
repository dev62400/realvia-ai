"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { createUpload } from "@/server/actions/library";
import type { Done } from "@/server/action";
import { Button, cx, Notice } from "./ui";

/** Recharge les données tant qu'une génération est en cours, de moins en moins souvent, et s'arrête quand l'onglet est caché. */
export function AutoRefresh({ active, every = 3500 }: { active: boolean; every?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    let wait = every, t = setTimeout(function tick() {
      if (!document.hidden) router.refresh();
      wait = Math.min(12_000, wait * 1.25);
      t = setTimeout(tick, wait);
    }, wait);
    return () => clearTimeout(t);
  }, [active, every, router]);
  return null;
}

/** Exécute une action serveur : état d'attente, erreur affichée, suite éventuelle. */
export function useAct() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = <T,>(fn: () => Promise<Done<T>>, then?: (d: T) => void) => start(async () => {
    setError(null);
    try {
      const r = await fn();
      if (r?.error !== undefined) setError(r.error);
      else if (r?.ok) then?.(r.data);
    } catch (e) {
      if (e && typeof e === "object" && "digest" in e) throw e; // redirection Next.js
      setError("Connexion interrompue. Vérifiez votre réseau et réessayez.");
    }
  });
  return { pending, error, setError, run };
}

export function ActButton({ action, confirm, done, children, ...p }: Omit<ComponentProps<typeof Button>, "action" | "onClick"> & { action: () => Promise<Done<any>>; confirm?: string; done?: string }) {
  const { pending, error, run } = useAct();
  const [asked, setAsked] = useState(false), [ok, setOk] = useState(false);
  useEffect(() => { if (!asked) return; const t = setTimeout(() => setAsked(false), 4000); return () => clearTimeout(t); }, [asked]);
  return (
    <span className={cx("inline-flex flex-col items-start gap-1", p.className?.includes("w-full") && "w-full")}>
      <Button {...p} disabled={pending || p.disabled} onClick={() => { if (confirm && !asked) return setAsked(true); setAsked(false); run(action, () => { if (done) { setOk(true); setTimeout(() => setOk(false), 2500); } }); }}>
        {pending ? "Un instant…" : asked ? confirm : ok ? done : children}
      </Button>
      {error && <span role="alert" className="max-w-[38ch] text-[13px] text-bad">{error}</span>}
    </span>
  );
}

export function Submit({ children, ...p }: ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return <Button kind="primary" {...p} type="submit" disabled={pending}>{pending ? "Un instant…" : children}</Button>;
}

export type Uploaded = { path: string; name: string; preview: string };
const ACCEPT = { media: "video/mp4,video/quicktime,video/webm,image/jpeg,image/png,image/webp", image: "image/jpeg,image/png,image/webp", video: "video/mp4,video/quicktime,video/webm", audio: "audio/mpeg,audio/wav,audio/mp4,audio/x-m4a" };
export async function upload(kind: keyof typeof ACCEPT, file: File): Promise<Done<Uploaded>> {
  const r = await createUpload(kind === "media" ? (file.type.startsWith("image/") ? "image" : "video") : kind, file.type, file.size);
  if (!r.ok) return r;
  const res = await fetch(r.data.url, { method: "PUT", headers: { "content-type": file.type }, body: file }).catch(() => null);
  return res?.ok ? { ok: true, data: { path: r.data.path, name: file.name, preview: URL.createObjectURL(file) } } : { error: `L'envoi de « ${file.name} » a échoué. Réessayez.` };
}

export function Drop({ kind, multiple, onDone, children }: { kind: keyof typeof ACCEPT; multiple?: boolean; onDone: (f: Uploaded[]) => void; children: ReactNode }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const take = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setError(null);
    const rs = await Promise.all([...files].slice(0, multiple ? 6 : 1).map((f) => upload(kind, f)));
    setBusy(false);
    const bad = rs.find((r) => r.error);
    if (bad?.error) setError(bad.error);
    const good = rs.flatMap((r) => (r.ok ? [r.data] : []));
    if (good.length) onDone(good);
    if (input.current) input.current.value = "";
  };
  return (
    <div>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take(e.dataTransfer.files); }}
        className={cx("flex min-h-20 cursor-pointer items-center justify-center rounded-[10px] border border-dashed px-4 py-4 text-center text-[14px] text-mute transition hover:border-violet hover:text-fg focus-within:border-violet", over ? "border-violet bg-violet/8 text-fg" : "border-line-strong", busy && "working pointer-events-none")}>
        <input ref={input} type="file" accept={ACCEPT[kind]} multiple={multiple} className="sr-only" onChange={(e) => void take(e.target.files)} />
        <span>{busy ? "Envoi en cours…" : children}</span>
      </label>
      {error && <Notice tone="bad" className="mt-2">{error}</Notice>}
    </div>
  );
}

/** Choix unique en pastilles, utilisable au clavier (boutons radio natifs). */
export function Chips<T extends string | number>({ label, value, options, onChange, disabled }: { label: string; value: T; options: readonly { id: T; label: string; hint?: string }[]; onChange: (v: T) => void; disabled?: (id: T) => boolean }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-[14px] font-medium text-soft">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label key={o.id} title={o.hint} className={cx("cursor-pointer rounded-lg border px-3 py-1.5 text-[14px] transition has-focus-visible:outline-2 has-focus-visible:outline-violet-soft", value === o.id ? "border-violet bg-violet/16 text-fg" : "border-line-strong text-soft hover:border-mute hover:text-fg", disabled?.(o.id) && "pointer-events-none opacity-40")}>
            <input type="radio" className="sr-only" name={label} checked={value === o.id} disabled={disabled?.(o.id)} onChange={() => onChange(o.id)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
