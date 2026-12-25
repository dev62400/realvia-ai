import type { Metadata } from "next";
import Link from "next/link";
import { SignInForm } from "@/components/auth-forms";
import { AuthShell } from "@/components/site";
import { Notice } from "@/components/ui";
export const metadata: Metadata = { title: "Connexion" };
export default async function Page({ searchParams }: { searchParams: Promise<{ lien?: string }> }) {
  return <AuthShell title="Se connecter" foot={<div className="flex justify-between gap-4"><Link href="/mot-de-passe">Mot de passe oublié</Link><Link href="/inscription">Créer un compte</Link></div>}>{(await searchParams).lien && <Notice tone="warn" className="mb-4">Ce lien a expiré ou a déjà servi. Connectez-vous ou demandez-en un nouveau.</Notice>}<SignInForm /></AuthShell>;
}
