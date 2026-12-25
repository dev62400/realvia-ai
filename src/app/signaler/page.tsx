import type { Metadata } from "next";
import { ReportForm } from "@/components/auth-forms";
import { SiteFooter, SiteHeader } from "@/components/site";
export const metadata: Metadata = { title: "Signaler un contenu" };
export default function Page() {
  return <><SiteHeader /><main className="mx-auto max-w-[600px] px-5 pt-12"><h1 className="text-[34px] leading-tight">Signaler une vidéo</h1><p className="mt-3 mb-8 text-soft">Une vidéo créée avec Realvia vous imite, invente un témoignage ou trompe le public ? Décrivez-la : nous pouvons suspendre l&apos;espace qui l&apos;a produite.</p><ReportForm /></main><SiteFooter /></>;
}
