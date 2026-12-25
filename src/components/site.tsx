import Link from "next/link";
import type { ReactNode } from "react";
import { ButtonLink, Logo } from "./ui";

export function SiteHeader() {
  return (
    <header className="mx-auto flex h-18 max-w-[1180px] items-center gap-7 px-5 sm:px-8">
      <Link href="/" aria-label="Accueil" className="flex"><Logo /></Link>
      <nav className="ml-auto hidden gap-7 text-[15px] text-soft md:flex" aria-label="Site"><Link href="/#methode" className="hover:text-fg">Méthode</Link><Link href="/#tarifs" className="hover:text-fg">Tarifs</Link><Link href="/transparence" className="hover:text-fg">Transparence</Link></nav>
      <div className="ml-auto flex items-center gap-1.5 md:ml-0"><ButtonLink kind="quiet" href="/connexion" className="max-[400px]:hidden">Se connecter</ButtonLink><ButtonLink kind="solid" href="/inscription">Commencer</ButtonLink></div>
    </header>
  );
}
export function SiteFooter() {
  return <footer className="mt-28 border-t border-line"><div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-7 gap-y-3 px-5 py-9 text-[14.5px] text-mute sm:px-8"><Logo className="text-fg" /><nav className="flex flex-wrap gap-x-7 gap-y-2 sm:ml-auto" aria-label="Pied de page"><Link href="/transparence" className="hover:text-fg">Règles et transparence</Link><Link href="/signaler" className="hover:text-fg">Signaler un contenu</Link><Link href="/connexion" className="hover:text-fg">Se connecter</Link></nav></div></footer>;
}
export function AuthShell({ title, text, children, foot }: { title: string; text?: string; children: ReactNode; foot: ReactNode }) {
  return <main className="flex min-h-dvh flex-col items-center px-5 py-10"><Link href="/" aria-label="Accueil" className="flex"><Logo /></Link><div className="my-auto w-full max-w-[400px] py-10"><h1 className="text-[28px] leading-tight">{title}</h1>{text && <p className="mt-2 text-mute">{text}</p>}<div className="mt-7">{children}</div><div className="mt-6 text-[14.5px] text-mute [&_a]:text-violet-soft [&_a:hover]:text-fg">{foot}</div></div></main>;
}
