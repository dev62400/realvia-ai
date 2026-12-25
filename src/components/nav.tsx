"use client";
import { CreditCard, Cube, FilmSlate, FolderOpen, GearSix, House, List, PaintBrush, Plus, ShieldCheck, TextAlignLeft, UsersThree, VideoCamera, X, type Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/server/actions/auth";
import { cx, int, Logo } from "./ui";

const ITEMS: [string, string, Icon][] = [
  ["/app", "Tableau de bord", House], ["/app/creer", "Créer une vidéo", Plus], ["/app/clips", "Monter mes clips", VideoCamera], ["/app/personnages", "Mes personnages", UsersThree], ["/app/produits", "Mes produits", Cube], ["/app/scripts", "Générateur de scripts", TextAlignLeft],
  ["/app/projets", "Mes projets", FilmSlate], ["/app/bibliotheque", "Bibliothèque", FolderOpen], ["/app/marque", "Identité de marque", PaintBrush], ["/app/abonnement", "Abonnement", CreditCard], ["/app/parametres", "Paramètres", GearSix],
];

export function Nav({ workspace, credits, plan, admin, ai, scripts }: { ai: boolean; scripts: boolean; workspace: string; credits: number | null; plan: string; admin: boolean }) {
  const path = usePathname(), [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  // Le menu ne montre que ce qui marche : sans moteur IA, « Créer une vidéo » ouvre le montage gratuit.
  const base = ITEMS.filter(([href]) => (ai || !["/app/clips", "/app/personnages"].includes(href)) && (scripts || href !== "/app/scripts")).map((x) => (!ai && x[0] === "/app/creer" ? (["/app/clips", x[1], x[2]] as typeof x) : x));
  const items = admin ? [...base, ["/admin", "Administration", ShieldCheck] as [string, string, Icon]] : base;
  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-ink px-4 lg:hidden"><Link href="/app"><Logo /></Link><button type="button" aria-label={open ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={open} onClick={() => setOpen(!open)} className="grid size-10 place-items-center">{open ? <X size={22} /> : <List size={22} />}</button></div>
      <aside className={cx("fixed inset-x-0 top-14 bottom-0 z-20 flex-col overflow-y-auto bg-ink px-3 py-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-[244px] lg:shrink-0 lg:border-r lg:border-line lg:py-6", open ? "flex" : "hidden")}>
        <Link href="/app" className="mb-7 hidden px-3 lg:block"><Logo /></Link>
        <nav aria-label="Menu principal"><ul className="space-y-0.5">{items.map(([href, label, I]) => {
          const on = href === "/app" ? path === href : path.startsWith(href);
          return <li key={href}><Link href={href} aria-current={on ? "page" : undefined} className={cx("flex items-center gap-3 rounded-[9px] px-3 py-2 text-[14.5px] transition", on ? "bg-raised text-fg" : "text-mute hover:bg-panel hover:text-fg")}><I size={19} weight={on ? "fill" : "regular"} className={on ? "text-violet-soft" : ""} />{label}</Link></li>;
        })}</ul></nav>
        <div className="mt-auto pt-6">
          <Link href="/app/abonnement" className="block rounded-[12px] border border-line bg-panel p-3.5 transition hover:border-line-strong"><span className="num block text-[21px] leading-none font-semibold">{credits === null ? "Illimité" : int(credits)}</span><span className="mt-1 block text-[13px] text-mute">{credits === null ? "" : "crédits · "}offre {plan}</span></Link>
          <div className="mt-3 flex items-center justify-between gap-2 px-1 text-[13.5px]"><span className="truncate text-mute">{workspace}</span><button type="button" onClick={() => void signOut()} className="shrink-0 text-mute hover:text-fg">Déconnexion</button></div>
        </div>
      </aside>
    </>
  );
}
