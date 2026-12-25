import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/site";
export const metadata: Metadata = { title: "Mot de passe oublié" };
export default function Page() {
  return <AuthShell title="Mot de passe oublié" text="Le lien reçu ouvre vos paramètres, où vous choisirez un nouveau mot de passe." foot={<Link href="/connexion">Retour à la connexion</Link>}><ResetForm /></AuthShell>;
}
