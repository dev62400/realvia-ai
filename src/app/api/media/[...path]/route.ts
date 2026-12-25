import { signedUrl } from "@/core/db";
import { getSession } from "@/server/session";

/** Porte unique vers le stockage privé : vérifie l'appartenance puis redirige vers une URL signée de courte durée. */
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const s = await getSession();
  if (!s) return new Response("Non autorisé", { status: 401 });
  const parts = (await params).path;
  const path = parts.join("/");
  const shared = parts[0] === "apercus" && parts.length === 2;
  if (parts.some((p) => p === ".." || p === "") || !(shared || parts[0] === s.workspace.id || s.isAdmin)) return new Response("Introuvable", { status: 404 });
  const name = new URL(req.url).searchParams.get("telecharger")?.replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 100);
  try {
    const url = await signedUrl(path, 3600, name || undefined);
    return new Response(null, { status: 302, headers: { location: url, "cache-control": name ? "no-store" : "private, max-age=1800" } });
  } catch { return new Response("Introuvable", { status: 404 }); }
}
