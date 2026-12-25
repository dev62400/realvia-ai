import type { Metadata } from "next";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site";
export const metadata: Metadata = { title: "Règles et transparence" };
const RULES: [string, string][] = [
  ["Des personnages fictifs, toujours adultes", "Les personnages sont générés à partir d'une description. Il n'est pas possible d'importer le visage d'une personne, ni de demander une célébrité ou une personne nommée. L'âge minimum est de 21 ans."],
  ["Pas de faux témoignage", "Un personnage présente le produit au nom de la marque. Il ne peut pas dire qu'il l'a acheté, testé ou adopté. Les phrases de ce type sont bloquées dans l'éditeur et une seconde fois avant toute génération."],
  ["Pas de recommandation inventée", "« Recommandé par les dermatologues », « approuvé par les stars » : ces formules sont refusées. Une promesse de guérison aussi."],
  ["Des arguments vérifiables", "Le script s'appuie sur la fiche produit que vous avez validée. Un argument absent de la fiche est signalé pour que vous le retiriez ou le prouviez."],
  ["Une mention visible", "Chaque vidéo exportée porte la mention « Vidéo générée par IA », dans la langue de la vidéo, et la même information dans ses métadonnées. La mention ne se désactive pas. Pensez aussi à cocher l'étiquette IA de TikTok, Meta ou YouTube à la publication."],
  ["Vos données", "Vos fichiers sont stockés dans un espace privé, accessible par des liens temporaires. Les images et textes utiles à la génération sont transmis aux moteurs IA. Vous pouvez supprimer votre compte et tous vos fichiers depuis les paramètres."],
];
export default function Page() {
  return <><SiteHeader /><main className="mx-auto max-w-[760px] px-5 pt-12"><h1 className="text-[clamp(32px,5vw,46px)] leading-[1.08]">Une publicité IA doit se présenter comme telle</h1><p className="mt-4 text-[17px] text-soft">Ces règles s&apos;appliquent à tous les comptes et sont intégrées au produit.</p><div className="mt-12 space-y-9">{RULES.map(([t, d]) => <section key={t}><h2 className="text-[20px]">{t}</h2><p className="mt-1.5 max-w-[64ch] text-soft">{d}</p></section>)}</div><p className="mt-12 text-soft">Une vidéo ne respecte pas ces règles ? <Link href="/signaler" className="text-violet-soft hover:text-fg">Signalez-la</Link>.</p></main><SiteFooter /></>;
}
