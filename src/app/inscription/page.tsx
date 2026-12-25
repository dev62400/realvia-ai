import type { Metadata } from "next";
import Link from "next/link";
import { SignUpForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/site";
export const metadata: Metadata = { title: "Créer un compte" };
export default function Page() {
  return <AuthShell title="Créer votre espace" text="60 crédits offerts, sans carte bancaire." foot={<>Déjà inscrit ? <Link href="/connexion">Se connecter</Link></>}><SignUpForm /></AuthShell>;
}
