import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { admin, ok } from "@/core/db";
import { env } from "@/core/env";
import { ADMIN_PLAN, capPlan, planOf } from "@/core/plans";
import type { Workspace } from "@/core/types";

/** Client lié à la session du visiteur : soumis aux règles RLS. */
export async function userClient() {
  const jar = await cookies();
  return createServerClient(env.supabaseUrl, env.supabasePublishable, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => { try { for (const c of list) jar.set(c.name, c.value, c.options); } catch { /* rendu serveur : proxy.ts rafraîchit la session */ } },
    },
  });
}

export type Session = { userId: string; email: string; fullName: string; isAdmin: boolean; workspace: Workspace };

export const getSession = cache(async (): Promise<Session | null> => {
  const { data } = await (await userClient()).auth.getUser();
  if (!data.user) return null;
  const db = admin();
  const profile = (await db.from("profiles").select("*").eq("id", data.user.id).maybeSingle()).data;
  if (!profile) return null;
  // Uniquement sur une adresse confirmée : sinon, n'importe qui pourrait s'inscrire avec l'e-mail d'un administrateur.
  if (profile.role !== "admin" && data.user.email_confirmed_at && (env.personal || env.adminEmails.includes((data.user.email ?? "").toLowerCase()))) {
    await db.from("profiles").update({ role: "admin" }).eq("id", profile.id);
    profile.role = "admin";
  }
  const member = (await db.from("workspace_members").select("workspaces(*)").eq("user_id", data.user.id).order("created_at").limit(1).maybeSingle()).data as { workspaces: unknown } | null;
  if (!member) return null;
  return { userId: profile.id, email: profile.email, fullName: profile.full_name, isAdmin: profile.role === "admin", workspace: member.workspaces as Workspace };
});

export async function requireSession(): Promise<Session> {
  return (await getSession()) ?? redirect("/connexion");
}
export async function requireAdmin(): Promise<Session> {
  const s = await requireSession();
  if (!s.isAdmin) redirect("/app");
  return s;
}

/** Lecture d'une ligne de l'espace courant ; toute autre ligne est « introuvable ». */
export async function own<T>(table: string, id: string, ws: string): Promise<T> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Élément introuvable.");
  return ok(await admin().from(table).select("*").eq("id", id).eq("workspace_id", ws).maybeSingle()) as T;
}
export async function list<T>(table: string, ws: string, limit = 200): Promise<T[]> {
  return ok(await admin().from(table).select("*").eq("workspace_id", ws).order("created_at", { ascending: false }).limit(limit)) as T[];
}
export const planFor = (s: Session) => capPlan(s.isAdmin ? ADMIN_PLAN : planOf(s.workspace.plan), env.maxResolution);
