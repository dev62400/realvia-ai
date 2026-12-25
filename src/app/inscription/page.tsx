import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/site";
import { Notice } from "@/components/ui";
import { env } from "@/core/env";

export const metadata: Metadata = { title: "Créer un compte", referrer: "no-referrer" };
export default async function Page({ searchParams }: { searchParams: Promise<{ invitation?: string | string[] }> }) {
  const code = (await searchParams).invitation, invitation = typeof code === "string" ? code : undefined, closed = env.signupsClosed && !invitation;
  return <AuthShell title="Créer votre espace" text={invitation ? "Votre invitation donne un accès administrateur, illimité et gratuit." : closed ? "" : "60 crédits offerts, sans carte bancaire."} foot={<>Déjà inscrit ? <Link href="/connexion">Se connecter</Link></>}>
    {closed ? <Notice>Les inscriptions ne sont pas encore ouvertes. Revenez bientôt.</Notice> : <SignUpForm invitation={invitation} />}
  </AuthShell>;
}
