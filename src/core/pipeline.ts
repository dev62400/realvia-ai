// Machine à états d'un projet, partagée par le site (lancements) et le worker (avancement).
import { admin, done, enqueue, ok, type NewJob } from "./db";
import { animateCredits, keyframeCredits } from "./pricing";
import type { Project, Scene } from "./types";

export async function loadProject(id: string): Promise<{ project: Project; scenes: Scene[] }> {
  const project = ok(await admin().from("projects").select("*").eq("id", id).single()) as Project;
  const scenes = ok(await admin().from("scenes").select("*").eq("project_id", id).order("position")) as Scene[];
  return { project, scenes };
}
export const setProject = async (id: string, patch: Partial<Project>) => done(await admin().from("projects").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id));
export const setScene = async (id: string, patch: Partial<Scene>) => done(await admin().from("scenes").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id));

export const LAUNCH_ERRORS = {
  insufficient_credits: "Crédits insuffisants. Rechargez votre compte pour continuer.",
  suspended: "Cet espace est suspendu. Contactez le support.",
  already_running: "Une génération est déjà en cours sur cet élément.",
} as const;

export const keyframeJob = (p: Project, s: Scene): NewJob => ({ type: "scene_keyframe", target_id: s.id, scene_id: s.id, project_id: p.id, credits: p.engine === "sandbox" ? 1 : keyframeCredits(p.brief.resolution) });
export const animateJob = (p: Project, s: Scene): NewJob => ({ type: "scene_animate", target_id: s.id, scene_id: s.id, project_id: p.id, credits: s.source_path ? 0 : animateCredits(s, p.brief.resolution, p.engine) });

/** Débite, met en file et marque les scènes, dans une seule transaction. Renvoie un message d'erreur, ou null si tout est parti. */
export async function launch(p: Project, scenes: Scene[], step: "keyframe" | "animate"): Promise<string | null> {
  if (!scenes.length) return null;
  const r = await enqueue(p.workspace_id, `${step === "keyframe" ? "Images" : scenes.every((s) => s.source_path) ? "Clips" : "Animation"} · ${p.title}`, scenes.map((s) => (step === "keyframe" ? keyframeJob : animateJob)(p, s)));
  return r === "ok" ? null : LAUNCH_ERRORS[r];
}

export async function render(p: Pick<Project, "id" | "workspace_id">): Promise<string | null> {
  const r = await enqueue(p.workspace_id, "Montage", [{ type: "project_render", target_id: p.id, project_id: p.id }]);
  return r === "ok" || r === "already_running" ? null : LAUNCH_ERRORS[r];
}

/** Appelée après chaque scène terminée : décide de la suite du projet. */
export async function advance(projectId: string): Promise<void> {
  const next = ok(await admin().rpc("sync_project", { p_project: projectId })) as string;
  if (next !== "complete" && next !== "storyboard_ready") return;
  const { project, scenes } = await loadProject(projectId);
  if (next === "complete") {
    const error = await render(project);
    if (error) await setProject(projectId, { status: "failed", error });
  } else if (project.auto_animate) {
    const error = await launch(project, scenes.filter((s) => s.status === "keyframe_ready"), "animate");
    if (error && error !== LAUNCH_ERRORS.already_running) await setProject(projectId, { error });
  }
}
