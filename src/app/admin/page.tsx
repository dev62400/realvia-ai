import type { Metadata } from "next";
import Link from "next/link";
import { ActButton } from "@/components/client";
import { cx, date, int, Logo, PageHead } from "@/components/ui";
import { labelOf, REPORT_CATEGORIES } from "@/core/catalog";
import { admin, ok } from "@/core/db";
import { planOf } from "@/core/plans";
import { EUR_PER_USD } from "@/core/pricing";
import type { Workspace } from "@/core/types";
import { resolveReport } from "@/server/actions/admin";
import { requireAdmin } from "@/server/session";
import { DailyChart } from "./chart";
import { WorkspaceControls } from "./controls";
export const metadata: Metadata = { title: "Administration" };

type Stats = { users: number; new_users: number; subscribers: number; revenue_cents: number; cost_usd: number; videos: number; jobs: number; failed: number; queued: number; credits_spent: number; open_reports: number; providers: { provider: string; model: string; operation: string; calls: number; failures: number; cost_usd: number; latency_ms: number }[]; daily: { day: string; revenue: number; cost: number }[] };
const eur = (n: number, d = 0) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: d }).format(n);
const TABS = { apercu: "Vue d'ensemble", clients: "Clients", generations: "Générations", paiements: "Paiements", signalements: "Signalements" } as const;
const TYPES: Record<string, string> = { product_analyze: "Analyse produit", character_generate: "Personnage", scene_keyframe: "Image de scène", scene_animate: "Animation", project_render: "Montage" };
const JOB: Record<string, string> = { queued: "En attente", running: "En cours", succeeded: "Réussie", failed: "Échouée" };

export default async function Page({ searchParams }: { searchParams: Promise<{ vue?: string }> }) {
  await requireAdmin();
  const q = (await searchParams).vue, tab = (q && q in TABS ? q : "apercu") as keyof typeof TABS;
  const st = ok(await admin().rpc("admin_stats", { p_days: 30 })) as Stats;
  return (
    <div className="mx-auto max-w-[1240px] px-4 py-6 sm:px-8">
      <div className="mb-8 flex items-center justify-between"><Link href="/app"><Logo /></Link><Link href="/app" className="text-[14px] text-mute hover:text-fg">Retour à l&apos;application</Link></div>
      <PageHead title="Administration" />
      <nav className="mb-8 flex gap-1 overflow-x-auto border-b border-line" aria-label="Sections">{Object.entries(TABS).map(([k, l]) => <Link key={k} href={`/admin?vue=${k}`} aria-current={tab === k ? "page" : undefined} className={cx("-mb-px shrink-0 border-b-2 px-3.5 py-2.5 text-[15px]", tab === k ? "border-violet text-fg" : "border-transparent text-mute hover:text-fg")}>{l}{k === "signalements" && st.open_reports > 0 && <span className="num ml-1.5 text-warn">{st.open_reports}</span>}</Link>)}</nav>
      {tab === "apercu" && <Overview st={st} />}{tab === "clients" && <Clients />}{tab === "generations" && <Jobs />}{tab === "paiements" && <Payments />}{tab === "signalements" && <Reports />}
    </div>
  );
}

function Table({ head, children, empty }: { head: string[]; children: React.ReactNode[]; empty: string }) {
  return children.length ? <div className="overflow-x-auto"><table className="num w-full min-w-[720px] text-[14.5px]"><thead><tr className="text-left text-[13.5px] text-mute">{head.map((h) => <th key={h} className="border-b border-line py-2 pr-4 font-normal">{h}</th>)}</tr></thead><tbody className="[&_td]:border-b [&_td]:border-line [&_td]:py-2.5 [&_td]:pr-4 [&_td]:align-top">{children}</tbody></table></div> : <p className="py-10 text-center text-mute">{empty}</p>;
}

function Overview({ st }: { st: Stats }) {
  const revenue = st.revenue_cents / 100, cost = Number(st.cost_usd) * EUR_PER_USD, margin = revenue ? (revenue - cost) / revenue : null;
  const k: [string, string, string][] = [["Revenus", eur(revenue), `${st.subscribers} abonnés`], ["Coûts API", eur(cost, 2), `au taux de ${String(EUR_PER_USD).replace(".", ",")} € pour 1 $`], ["Marge sur coûts API", margin === null ? "–" : `${Math.round(margin * 100)} %`, "avant frais Stripe et hébergement"], ["Vidéos montées", int(st.videos), `${int(st.credits_spent)} crédits dépensés`], ["Générations échouées", st.jobs ? `${((st.failed / st.jobs) * 100).toFixed(1).replace(".", ",")} %` : "–", `${st.failed} sur ${st.jobs}, ${st.queued} en file`], ["Utilisateurs", int(st.users), `${st.new_users} nouveaux`]];
  return <div className="space-y-12"><section><h2 className="mb-4 text-[19px]">30 derniers jours</h2><dl className="grid grid-cols-2 gap-x-6 gap-y-7 md:grid-cols-3">{k.map(([l, v, h]) => <div key={l}><dt className="text-[14px] text-mute">{l}</dt><dd className="mt-0.5 text-[29px] leading-tight font-semibold">{v}</dd><dd className="text-[13px] text-mute">{h}</dd></div>)}</dl></section>
    <section className="card p-5"><h2 className="mb-3 text-[17px]">Revenus et coûts par jour</h2><DailyChart data={st.daily.map((d) => ({ day: d.day, revenue: Number(d.revenue), cost: Number(d.cost) * EUR_PER_USD }))} /></section>
    <section><h2 className="mb-3 text-[19px]">Coûts par moteur</h2><Table empty="Aucun appel sur la période." head={["Fournisseur", "Modèle", "Opération", "Appels", "Échecs", "Délai moyen", "Coût"]}>{st.providers.map((p) => <tr key={p.provider + p.model + p.operation}><td>{p.provider}</td><td className="text-mute">{p.model}</td><td>{p.operation}</td><td>{int(p.calls)}</td><td className={p.failures ? "text-bad" : ""}>{p.failures}</td><td>{p.latency_ms ? `${(p.latency_ms / 1000).toFixed(1).replace(".", ",")} s` : ""}</td><td>{Number(p.cost_usd).toFixed(2).replace(".", ",")} $</td></tr>)}</Table></section></div>;
}

async function Clients() {
  const rows = ok(await admin().from("workspaces").select("*, workspace_members(profiles(email, role))").order("created_at", { ascending: false }).limit(200)) as unknown as (Workspace & { workspace_members: { profiles: { email: string; role: string } | null }[] })[];
  return <Table empty="Aucun client." head={["Espace", "Offre", "Crédits", "Inscription", ""]}>{rows.map((w) => { const free = w.workspace_members.some((m) => m.profiles?.role === "admin"); return <tr key={w.id}><td><span className="block font-medium">{w.name}{w.suspended && <span className="ml-2 text-[13px] text-bad">suspendu</span>}</span><span className="text-[13px] text-mute">{w.workspace_members.map((m) => m.profiles?.email).join(", ")}</span></td><td>{free ? "Administrateur" : planOf(w.plan).name}{w.subscription_status && <span className="block text-[13px] text-mute">{w.subscription_status}</span>}</td><td>{free ? "Illimité" : int(w.credits)}</td><td>{date(w.created_at)}</td><td><WorkspaceControls id={w.id} suspended={w.suspended} /></td></tr>; })}</Table>;
}

async function Jobs() {
  const rows = ok(await admin().from("jobs").select("id, type, status, attempts, credits, error, created_at, workspaces(name)").order("created_at", { ascending: false }).limit(150)) as unknown as { id: string; type: string; status: string; attempts: number; credits: number; error: string | null; created_at: string; workspaces: { name: string } | null }[];
  return <Table empty="Aucune génération." head={["Date", "Espace", "Type", "État", "Essais", "Crédits", "Erreur"]}>{rows.map((j) => <tr key={j.id}><td className="whitespace-nowrap">{new Date(j.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</td><td>{j.workspaces?.name}</td><td>{TYPES[j.type]}</td><td className={j.status === "failed" ? "text-bad" : j.status === "succeeded" ? "text-good" : ""}>{JOB[j.status]}</td><td>{j.attempts}</td><td>{j.credits}</td><td className="max-w-[360px] text-[13px] break-words text-mute">{j.error}</td></tr>)}</Table>;
}

async function Payments() {
  const rows = ok(await admin().from("payments").select("*, workspaces(name)").order("created_at", { ascending: false }).limit(200)) as unknown as { id: string; label: string; amount_cents: number; currency: string; stripe_ref: string; created_at: string; workspaces: { name: string } | null }[];
  return <Table empty="Aucun paiement." head={["Date", "Espace", "Achat", "Montant", "Référence Stripe"]}>{rows.map((p) => <tr key={p.id}><td>{date(p.created_at)}</td><td>{p.workspaces?.name}</td><td>{p.label}</td><td>{eur(p.amount_cents / 100, 2)}</td><td className="text-[13px] text-mute">{p.stripe_ref}</td></tr>)}</Table>;
}

async function Reports() {
  const rows = ok(await admin().from("reports").select("*").order("created_at", { ascending: false }).limit(200)) as { id: string; reporter_email: string; content_ref: string; category: string; details: string; status: string; created_at: string }[];
  return <Table empty="Aucun signalement." head={["Date", "Motif", "Contenu visé", "Détails", ""]}>{rows.map((r) => <tr key={r.id}><td>{date(r.created_at)}</td><td>{labelOf(REPORT_CATEGORIES, r.category)}<span className="block text-[13px] text-mute">{r.reporter_email}</span></td><td className="max-w-[240px] break-words">{r.content_ref}</td><td className="max-w-[360px] break-words text-soft">{r.details}</td><td>{r.status === "open" ? <ActButton small action={resolveReport.bind(null, r.id)}>Marquer traité</ActButton> : <span className="text-[13.5px] text-good">Traité</span>}</td></tr>)}</Table>;
}
