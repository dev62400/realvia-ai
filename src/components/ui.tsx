import Link from "next/link";
import { useId, type ComponentProps, type ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const look = {
  primary: "brand-fill text-white hover:brightness-110 active:brightness-95",
  solid: "bg-fg text-ink hover:bg-white",
  ghost: "border border-line-strong text-fg hover:bg-raised",
  quiet: "text-soft hover:text-fg hover:bg-raised",
  danger: "border border-bad/40 text-bad hover:bg-bad/10",
};
type Look = keyof typeof look;
const base = "inline-flex items-center justify-center gap-2 rounded-[10px] px-4 h-10 text-[14.5px] font-medium whitespace-nowrap transition duration-150 disabled:opacity-45 disabled:pointer-events-none";

export const Button = ({ kind = "ghost", small, className, ...p }: ComponentProps<"button"> & { kind?: Look; small?: boolean }) => <button type="button" {...p} className={cx(base, look[kind], small && "h-8! px-3! text-[13.5px]!", className)} />;
export const ButtonLink = ({ kind = "ghost", small, className, ...p }: ComponentProps<typeof Link> & { kind?: Look; small?: boolean }) => <Link {...p} className={cx(base, look[kind], small && "h-8! px-3! text-[13.5px]!", className)} />;

export function Logo({ className }: { className?: string }) {
  const id = useId(); // un identifiant partagé casserait le dégradé quand un autre logo est masqué
  return (
    <span className={cx("inline-flex items-center gap-2.5 font-semibold tracking-tight text-[17px]", className)}>
      <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden><defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#8a4dff" /><stop offset="1" stopColor="#3f6fff" /></linearGradient></defs><rect width="32" height="32" rx="9" fill={`url(#${id})`} /><path d="M10 24V8h7a5 5 0 0 1 1.6 9.7L23 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
      Realvia
    </span>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  return <label className={cx("block", className)}><span className="mb-1.5 block text-[14px] font-medium text-soft">{label}</span>{children}{hint && <span className="mt-1.5 block text-[13px] text-mute">{hint}</span>}</label>;
}

export function PageHead({ title, text, children }: { title: string; text?: string; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0"><h1 className="text-[27px] leading-tight">{title}</h1>{text && <p className="mt-1.5 max-w-[62ch] text-mute">{text}</p>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function Notice({ tone = "info", children, className }: { tone?: "info" | "warn" | "bad" | "good"; children: ReactNode; className?: string }) {
  const c = { info: "border-line-strong bg-raised text-soft", warn: "border-warn/35 bg-warn/8 text-warn", bad: "border-bad/35 bg-bad/8 text-bad", good: "border-good/35 bg-good/8 text-good" }[tone];
  return <div role={tone === "bad" ? "alert" : "status"} className={cx("rounded-[10px] border px-3.5 py-2.5 text-[14px]", c, className)}>{children}</div>;
}

export function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return <div className="rounded-card border border-dashed border-line-strong px-6 py-14 text-center"><h2 className="text-[18px]">{title}</h2><p className="mx-auto mt-1.5 max-w-[46ch] text-mute">{text}</p>{children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}</div>;
}

export const STATUS: Record<string, { label: string; tone: "work" | "good" | "bad" | "wait" }> = {
  draft: { label: "À générer", tone: "wait" }, storyboard: { label: "Images en cours", tone: "work" }, storyboard_ready: { label: "Storyboard à valider", tone: "wait" }, animating: { label: "Animation en cours", tone: "work" },
  rendering: { label: "Montage en cours", tone: "work" }, ready: { label: "Prête", tone: "good" }, failed: { label: "Échec", tone: "bad" }, pending: { label: "En cours", tone: "work" },
  keyframe_pending: { label: "Image en cours", tone: "work" }, keyframe_ready: { label: "Image prête", tone: "wait" }, clip_pending: { label: "Animation en cours", tone: "work" },
};
export function Status({ value, label }: { value: string; label?: string }) {
  const s = STATUS[value] ?? { label: value, tone: "wait" as const };
  const dot = { work: "bg-violet animate-pulse", good: "bg-good", bad: "bg-bad", wait: "bg-warn" }[s.tone];
  return <span className="inline-flex items-center gap-1.5 text-[13px] text-soft"><span className={cx("size-1.5 rounded-full", dot)} aria-hidden />{label ?? s.label}</span>;
}
export const isWorking = (s: string) => STATUS[s]?.tone === "work";

export const media = (path: string | null | undefined, download?: string) => (path ? `/api/media/${path}${download ? `?telecharger=${encodeURIComponent(download)}` : ""}` : undefined);

/** Image du stockage privé. Le cadre garde sa place pendant le chargement ou la génération. */
export function Shot({ path, alt, ratio = "3/4", working, className, fit = "cover" }: { path?: string | null; alt: string; ratio?: string; working?: boolean; className?: string; fit?: "cover" | "contain" }) {
  return (
    <div className={cx("overflow-hidden bg-raised", working && "working", className)} style={{ aspectRatio: ratio }}>
      {path ? <img src={media(path)} alt={alt} loading="lazy" decoding="async" className={cx("size-full", fit === "cover" ? "object-cover" : "object-contain")} /> : <span className="sr-only">{alt}</span>}
    </div>
  );
}
export const date = (d: string) => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
export const int = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
