import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/site";
import { TryLine } from "@/components/try-line";
import { ButtonLink, cx, int } from "@/components/ui";
import { ENVIRONMENTS, LANGUAGES, STYLES } from "@/core/catalog";
import { PACKS, PLANS } from "@/core/plans";
import { keyframeCredits, TYPICAL_CREDITS } from "@/core/pricing";

const STEPS: [string, string][] = [
  ["Importez le produit", "Un lien Shopify, des photos ou une vidéo. Realvia en tire une fiche : formes, couleurs, prise en main, arguments. Vous la corrigez si besoin."],
  ["Créez le visage de la marque", "Âge, peau, coiffure, tenue, caractère, voix. Le personnage est enregistré avec ses images de référence et garde le même visage d'une campagne à l'autre."],
  ["Choisissez un script", "Trois angles à comparer, écrits à partir de vos arguments vérifiés. Accroche dans les trois premières secondes, appel à l'action à la fin. Chaque mot se modifie."],
  ["Validez le storyboard", `Une image par scène avant d'animer quoi que ce soit. Une scène ne convient pas ? Vous ne régénérez que celle-là, pour ${keyframeCredits("1080p")} crédits.`],
  ["Montez et exportez", "Coupes, sous-titres animés, prix, logo, musique et traduction dans l'éditeur. Export prêt pour TikTok, Reels, Shorts et YouTube."],
];
const FAQ: [string, string][] = [
  ["À qui appartiennent les vidéos ?", "Vous pouvez les diffuser en publicité, dans les limites des conditions des moteurs IA utilisés. L'offre Découverte ajoute un filigrane et reste réservée aux essais."],
  ["La mention « Vidéo générée par IA » est-elle obligatoire ?", "Oui. Elle est incrustée dans chaque export, parce que le règlement européen sur l'IA demande d'informer le public devant une personne artificielle réaliste."],
  ["Puis-je utiliser mon propre visage ou celui d'un acteur ?", "Pas pour l'instant. Seuls les personnages fictifs sont acceptés, tant qu'un parcours de consentement vérifié n'est pas en place."],
  ["Que se passe-t-il si une génération échoue ?", "Les crédits de l'étape sont rendus automatiquement."],
];

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="mx-auto max-w-[1180px] px-5 pt-12 sm:px-8 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-14 lg:pt-10">
          <div>
            <h1 className="text-[clamp(38px,5.2vw,64px)] leading-[1.02] font-semibold tracking-[-0.035em]">Des publicités vidéo avec un visage, sans tournage</h1>
            <p className="mt-5 max-w-[46ch] text-[18px] text-soft">Un personnage IA réaliste présente votre produit, dans le décor et la langue de votre choix. Vous gardez la main sur le script, chaque image et chaque coupe.</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3"><ButtonLink kind="primary" href="/inscription" className="h-12! px-6! text-[16px]!">Créer ma première vidéo</ButtonLink><span className="text-[14.5px] text-mute">60 crédits offerts, sans carte bancaire</span></div>
          </div>
          <div className="mt-14 lg:mt-0"><TryLine /></div>
        </section>

        <section id="methode" className="mx-auto max-w-[1180px] scroll-mt-8 px-5 pt-32 sm:px-8 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
          <div className="lg:sticky lg:top-12 lg:self-start"><h2 className="text-[clamp(28px,3.6vw,42px)] leading-[1.08]">Vous validez avant de payer l&apos;animation</h2><p className="mt-4 max-w-[42ch] text-[16.5px] text-soft">L&apos;animation représente l&apos;essentiel du coût d&apos;une vidéo IA. Le storyboard vous montre le résultat avant, pour quelques crédits.</p></div>
          <ol className="mt-10 lg:mt-0">{STEPS.map(([t, d], i) => <li key={t} className={cx("grid grid-cols-[2.2rem_1fr] border-t border-line py-6", i === STEPS.length - 1 && "border-b")}><span className="num pt-0.5 text-violet-soft">{i + 1}</span><div><h3 className="text-[19px]">{t}</h3><p className="mt-1 max-w-[58ch] text-soft">{d}</p></div></li>)}</ol>
        </section>

        <section className="mx-auto max-w-[1180px] px-5 pt-32 sm:px-8">
          <h2 className="max-w-[20ch] text-[clamp(28px,3.6vw,42px)] leading-[1.08]">Le même personnage, dans tous vos formats</h2>
          <dl className="mt-10 grid gap-x-12 gap-y-9 md:grid-cols-3">
            <div><dt className="text-[15px] font-medium text-violet-soft">{STYLES.length} styles</dt><dd className="mt-2 text-[16.5px] leading-relaxed text-soft">{STYLES.map((s) => s.label).join(", ")}.</dd></div>
            <div><dt className="text-[15px] font-medium text-violet-soft">{ENVIRONMENTS.length} décors, ou le vôtre</dt><dd className="mt-2 text-[16.5px] leading-relaxed text-soft">{ENVIRONMENTS.map((s) => s.label).join(", ")}. Vous pouvez aussi décrire un décor sur mesure.</dd></div>
            <div><dt className="text-[15px] font-medium text-violet-soft">{LANGUAGES.length} langues</dt><dd className="mt-2 text-[16.5px] leading-relaxed text-soft">{LANGUAGES.map((s) => s.label).join(", ")}. Une vidéo terminée se décline dans une autre langue avec le même visage.</dd></div>
          </dl>
        </section>

        <section id="tarifs" className="mx-auto max-w-[1180px] scroll-mt-8 px-5 pt-32 sm:px-8">
          <h2 className="text-[clamp(28px,3.6vw,42px)] leading-[1.08]">Tarifs</h2>
          <p className="mt-3 max-w-[60ch] text-[16.5px] text-soft">Le coût en crédits s&apos;affiche avant chaque génération. Une vidéo de 15 s en 1080p, voix verrouillée, demande environ {TYPICAL_CREDITS} crédits.</p>
          <ul className="mt-8 md:hidden">{PLANS.map((p) => <li key={p.id} className={cx("num border-t border-line py-4", p.id === "pro" && "-mx-3 rounded-lg bg-violet/8 px-3")}><div className="flex items-baseline justify-between gap-3"><span className="text-[18px] font-semibold">{p.name}</span><span>{p.priceEur ? <><span className="text-[19px] font-semibold">{p.priceEur} €</span> <span className="text-mute">/ mois</span></> : "Gratuit"}</span></div><div className="mt-1.5 flex items-end justify-between gap-4"><p className="text-[14.5px] text-soft">{p.credits ? `${int(p.credits)} crédits, environ ${Math.floor(p.credits / TYPICAL_CREDITS)} vidéos de 15 s` : "60 crédits offerts, essai court"}. {p.maxResolution === "4k" ? "4K" : p.maxResolution}{p.watermark && " avec filigrane"}, {p.characters} personnage{p.characters > 1 && "s"}.</p><ButtonLink small kind={p.id === "pro" ? "primary" : "ghost"} href="/inscription">Choisir</ButtonLink></div></li>)}</ul>
          <div className="mt-9 hidden md:block"><table className="num w-full text-left text-[15.5px]">
            <thead><tr className="text-[14px] text-mute [&>th]:pb-3 [&>th]:font-normal"><th>Offre</th><th>Prix HT</th><th>Crédits</th><th>Vidéos de 15 s</th><th>Qualité</th><th>Personnages</th><th><span className="sr-only">Action</span></th></tr></thead>
            <tbody>{PLANS.map((p) => <tr key={p.id} className={cx("border-t border-line [&>td]:py-4 [&>td]:pr-4", p.id === "pro" && "bg-violet/8")}>
              <td className="pl-3"><span className="block text-[17px] font-semibold">{p.name}</span><span className="text-[14px] text-mute">{p.pitch}</span></td>
              <td className="whitespace-nowrap">{p.priceEur ? <><span className="text-[19px] font-semibold">{p.priceEur} €</span> <span className="text-mute">/ mois</span></> : "Gratuit"}</td>
              <td className="whitespace-nowrap">{p.credits ? `${int(p.credits)} / mois` : "60 offerts"}</td><td>{p.credits ? `Environ ${Math.floor(p.credits / TYPICAL_CREDITS)}` : "Essai court"}</td><td className="whitespace-nowrap">{p.maxResolution === "4k" ? "4K" : p.maxResolution}{p.watermark && ", filigrane"}</td><td>{p.characters}</td>
              <td className="text-right"><ButtonLink small kind={p.id === "pro" ? "primary" : "ghost"} href="/inscription">Choisir</ButtonLink></td></tr>)}</tbody>
          </table></div>
          <p className="mt-5 text-[14.5px] text-mute">Crédits supplémentaires, sans expiration : {PACKS.map((p) => `${int(p.credits)} pour ${p.priceEur} €`).join(", ")}.</p>
        </section>

        <section className="mx-auto max-w-[1180px] px-5 pt-32 sm:px-8 lg:grid lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
          <h2 className="text-[clamp(28px,3.6vw,42px)] leading-[1.08]">Avant de commencer</h2>
          <div className="mt-8 lg:mt-0">{FAQ.map(([q, a]) => <details key={q} className="group border-t border-line last:border-b"><summary className="flex items-center justify-between gap-4 py-4.5 text-[17px] font-medium">{q}<span aria-hidden className="text-mute transition group-open:rotate-45">+</span></summary><p className="max-w-[62ch] pb-5 text-soft">{a}</p></details>)}<p className="mt-6 text-soft">Le détail des garde-fous est sur la page <Link href="/transparence" className="text-violet-soft hover:text-fg">Règles et transparence</Link>.</p></div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
