import { after } from "next/server";
import type { ReactNode } from "react";
import { Nav } from "@/components/nav";
import { Notice } from "@/components/ui";
import { capabilities } from "@/core/providers";
import { nudge } from "@/server/nudge";
import { planFor, requireSession } from "@/server/session";

export default async function Layout({ children }: { children: ReactNode }) {
  const s = await requireSession();
  const caps = capabilities();
  after(() => nudge(s.workspace.id));
  return (
    <div className="lg:flex">
      <Nav workspace={s.workspace.name} credits={s.isAdmin ? null : s.workspace.credits} plan={planFor(s).name} admin={s.isAdmin} ai={caps.ready} scripts={caps.text || caps.sandbox} />
      <main className="mx-auto w-full max-w-[1240px] min-w-0 px-4 py-7 sm:px-8 lg:py-9">
        {s.workspace.suspended && <Notice tone="bad" className="mb-6">Cet espace est suspendu. Contactez le support pour en connaître la raison.</Notice>}
        {children}
      </main>
    </div>
  );
}
