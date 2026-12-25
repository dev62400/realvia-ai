import { ButtonLink, Empty } from "@/components/ui";
export default function NotFound() {
  return <main className="mx-auto max-w-[560px] px-5 py-24"><Empty title="Page introuvable" text="Le lien est incomplet, ou l'élément a été supprimé."><ButtonLink href="/app">Aller au tableau de bord</ButtonLink></Empty></main>;
}
