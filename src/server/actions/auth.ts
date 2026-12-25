"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { admin } from "@/core/db";
import { env } from "@/core/env";
import { act, UserError } from "../action";
import { userClient } from "../session";

export type FormState = { error?: string; notice?: string };

export async function signIn(_: FormState, f: FormData): Promise<FormState> {
  const r = z.object({ email: z.email(), password: z.string().min(1) }).safeParse(Object.fromEntries(f));
  if (!r.success) return { error: "Indiquez votre e-mail et votre mot de passe." };
  const { error } = await (await userClient()).auth.signInWithPassword(r.data);
  if (error) return { error: error.code === "email_not_confirmed" ? "Confirmez d'abord votre adresse grâce à l'e-mail reçu." : "E-mail ou mot de passe incorrect." };
  redirect("/app");
}

export async function signUp(_: FormState, f: FormData): Promise<FormState> {
  const r = z.object({ email: z.email(), password: z.string().min(8), full_name: z.string().trim().min(1).max(120), company: z.string().trim().max(80), terms: z.literal("on") }).safeParse(Object.fromEntries(f));
  if (!r.success) {
    const k = r.error.issues[0]?.path[0];
    return { error: k === "password" ? "Le mot de passe doit contenir au moins 8 caractères." : k === "terms" ? "Acceptez les règles d'utilisation pour continuer." : "Vérifiez votre nom et votre e-mail." };
  }
  const { email, password, full_name, company } = r.data;
  const code = z.string().min(20).max(200).safeParse(f.get("invitation"));
  if (code.success) {
    const { data: state, error } = await admin().rpc("create_invited_account", { p_code: code.data, p_email: email, p_password: password, p_name: full_name, p_company: company });
    if (error) { console.error("Invitation :", error.message); return { error: "Inscription impossible pour le moment. Réessayez." }; }
    if (state !== "ok") return { error: state === "exists" ? "Un compte existe déjà avec cet e-mail. Connectez-vous." : "Cette invitation n'est plus valable." };
    const signed = await (await userClient()).auth.signInWithPassword({ email, password });
    redirect(signed.error ? "/connexion" : "/app");
  }
  if (env.signupsClosed) return { error: "Les inscriptions ne sont pas encore ouvertes." };
  const { data, error } = await (await userClient()).auth.signUp({ email, password, options: { data: { full_name, company }, emailRedirectTo: `${env.appUrl}/auth/confirm` } });
  if (error) return { error: error.code === "user_already_exists" ? "Un compte existe déjà avec cet e-mail. Connectez-vous." : error.code === "weak_password" ? "Choisissez un mot de passe plus solide." : "Inscription impossible pour le moment. Réessayez." };
  if (!data.session) return { notice: "Compte créé. Ouvrez l'e-mail que nous venons de vous envoyer pour confirmer votre adresse." };
  redirect("/app");
}

export async function requestReset(_: FormState, f: FormData): Promise<FormState> {
  const email = z.email().safeParse(f.get("email"));
  if (!email.success) return { error: "Indiquez une adresse e-mail valide." };
  await (await userClient()).auth.resetPasswordForEmail(email.data, { redirectTo: `${env.appUrl}/auth/confirm?suite=/app/parametres` });
  return { notice: "Si un compte existe avec cette adresse, un lien vient d'être envoyé." };
}

export async function signOut() {
  await (await userClient()).auth.signOut();
  redirect("/connexion");
}

export async function updateAccount(input: { fullName: string; company: string; password: string }) {
  return act(async (s) => {
    const v = z.object({ fullName: z.string().trim().min(1, "Indiquez votre nom.").max(120), company: z.string().trim().min(1, "Indiquez un nom d'espace.").max(80), password: z.union([z.literal(""), z.string().min(8, "Au moins 8 caractères.")]) }).parse(input);
    await admin().from("profiles").update({ full_name: v.fullName }).eq("id", s.userId);
    await admin().from("workspaces").update({ name: v.company }).eq("id", s.workspace.id);
    if (v.password) {
      const { error } = await (await userClient()).auth.updateUser({ password: v.password });
      if (error) throw new UserError("Mot de passe refusé. Choisissez-en un autre.");
    }
  });
}

/** Droit à l'effacement : fichiers, données de l'espace, puis compte. */
export async function deleteAccount(confirm: string) {
  const r = await act(async (s) => {
    if (confirm !== "SUPPRIMER") throw new UserError("Écrivez SUPPRIMER pour confirmer.");
    if (s.workspace.stripe_subscription_id && ["active", "trialing", "past_due"].includes(s.workspace.subscription_status ?? "")) throw new UserError("Résiliez d'abord votre abonnement depuis la page Abonnement.");
    const db = admin(), bucket = db.storage.from("media");
    const walk = async (prefix: string): Promise<string[]> => {
      const out: string[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data } = await bucket.list(prefix, { limit: 100, offset });
        for (const f of data ?? []) out.push(...(f.id ? [`${prefix}/${f.name}`] : await walk(`${prefix}/${f.name}`)));
        if ((data ?? []).length < 100) return out;
      }
    };
    const files = await walk(s.workspace.id);
    for (let i = 0; i < files.length; i += 100) await bucket.remove(files.slice(i, i + 100));
    await db.from("workspaces").delete().eq("id", s.workspace.id);
    await (await userClient()).auth.signOut();
    const { error } = await db.rpc("delete_account", { p_user: s.userId });
    if (error) throw new Error(error.message);
  });
  if (r.ok) redirect("/");
  return r;
}
