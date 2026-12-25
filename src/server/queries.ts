import "server-only";
import { admin } from "@/core/db";
import type { Project } from "@/core/types";

/** Première image de chaque projet, pour les vignettes des vidéos pas encore montées. */
export async function covers(projects: Project[]): Promise<Record<string, string | null>> {
  const ids = projects.filter((p) => !p.poster_path).map((p) => p.id);
  if (!ids.length) return {};
  const { data } = await admin().from("scenes").select("project_id, keyframe_path").in("project_id", ids).not("keyframe_path", "is", null).order("position", { ascending: false });
  return Object.fromEntries((data ?? []).map((s) => [s.project_id, s.keyframe_path]));
}
