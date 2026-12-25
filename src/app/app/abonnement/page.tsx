import type { Metadata } from "next";
import { ActButton, AutoRefresh } from "@/components/client";
import { cx, date, int, Notice, PageHead } from "@/components/ui";
import { admin } from "@/core/db";
import { env } from "@/core/env";
import { PACKS, PLANS } from "@/core/plans";
import { TYPICAL_CREDITS } from "@/core/pricing";
import { checkout, portal } from "@/server/actions/billing";
import { planFor, requireSession } from "@/server/session";
export const metadata: Metadata = { title: "Abonnement" };

export default async function Page({ searchParams }: { searchParams: Promise<{ paiement?: string }> }) {
  const s = await requireSession(), plan = planFor(s), paid = (await searchParams).paiement === "ok", on = !!env.stripe, buy = on && !s.isAdmin;
  const { data } = await admin().from("credit_ledger").select("*").eq("workspace_id", s.workspace.id).order("id", { ascending: false }).limit(30);
  const ledger = (data ?? []) as { id: number; delta: number; reason: string; created_at: string }[];
  return <><AutoRefresh active={paid} every={5000} /><PageHead title="Abonnement" text={s.isAdmin ? "Votre compte administrateur est illimité et gratuit." : `Offre ${plan.name} · ${int(s.workspace.credits)} crédits disponibles${s.workspace.current_period_end && s.workspace.stripe_subscription_id ? ` · période en cours jusqu'au ${date(s.workspace.current_period_end)}` : ""}`}>{s.workspace.stripe_customer_id && on && <ActButton action={portal}>Gérer mon abonnement</ActButton>}</PageHead>
    {paid && <Notice tone="good" className="mb-6">Paiement reçu. Vos crédits apparaissent dès que Stripe confirme, en général en quelques secondes.</Notice>}
    {!on && <Notice tone="warn" className="mb-6">Le paiement n&apos;est pas encore activé sur cette plateforme.{s.isAdmin && " Ajoutez STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET."}</Notice>}
    {s.isAdmin && <Notice className="mb-6">Voici les offres telles que vos clients les voient. L'achat est désactivé sur votre compte. Les moteurs IA vous facturent directement leurs générations : suivez ces coûts dans Administration.</Notice>}
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">{PLANS.filter((p) => p.priceEur > 0).map((p) => {
      const cur = p.id === plan.id;
      return <li key={p.id} className={cx("card flex flex-col p-5", cur && "border-violet!")}><h2 className="text-[18px]">{p.name}</h2><p className="mt-1 min-h-11 text-[14px] text-mute">{p.pitch}</p><p className="num mt-4 text-[30px] leading-none font-semibold">{p.priceEur} €<span className="text-[14px] font-normal text-mute"> HT / mois</span></p>
        <ul className="mt-5 mb-6 space-y-1.5 text-[14.5px] text-soft"><li className="num">{int(p.credits)} crédits par mois</li><li className="num">Environ {Math.floor(p.credits / TYPICAL_CREDITS)} vidéos de 15 s</li><li>Jusqu&apos;en {p.maxResolution === "4k" ? "4K" : p.maxResolution}, sans filigrane</li><li className="num">{p.characters} personnages</li></ul>
        <div className="mt-auto">{cur ? <p className="flex h-10 items-center text-[14.5px] text-violet-soft">Votre offre actuelle</p> : <ActButton kind={p.id === "pro" ? "primary" : "ghost"} className="w-full" disabled={!buy} action={checkout.bind(null, "plan", p.id)}>Choisir {p.name}</ActButton>}</div></li>;
    })}</ul>
    <div className="mt-12 grid gap-12 lg:grid-cols-2">
      <section><h2 className="mb-1 text-[19px]">Crédits supplémentaires</h2><p className="mb-4 text-[14px] text-mute">Ils s&apos;ajoutent à votre solde et n&apos;expirent pas.</p><ul>{PACKS.map((p) => <li key={p.id} className="flex items-center justify-between gap-3 border-b border-line py-3"><span className="num font-medium">{int(p.credits)} crédits</span><span className="num ml-auto text-mute">{p.priceEur} € HT</span><ActButton small disabled={!buy} action={checkout.bind(null, "pack", p.id)}>Acheter</ActButton></li>)}</ul></section>
      <section><h2 className="mb-4 text-[19px]">Mouvements</h2><ul className="max-h-80 overflow-y-auto">{ledger.map((l) => <li key={l.id} className="flex justify-between gap-4 border-b border-line py-2 text-[14.5px]"><span className="min-w-0 truncate">{l.reason}<span className="ml-2 text-[13px] text-mute">{date(l.created_at)}</span></span><span className={cx("num shrink-0", l.delta > 0 ? "text-good" : "text-soft")}>{l.delta > 0 ? "+" : ""}{int(l.delta)}</span></li>)}</ul></section>
    </div></>;
}
