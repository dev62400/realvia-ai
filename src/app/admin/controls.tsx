"use client";
import { useState } from "react";
import { ActButton, useAct } from "@/components/client";
import { Button } from "@/components/ui";
import { adjustCredits, setSuspended } from "@/server/actions/admin";
export function WorkspaceControls({ id, suspended }: { id: string; suspended: boolean }) {
  const [n, setN] = useState(""), { pending, error, run } = useAct();
  return <div className="flex flex-wrap items-start justify-end gap-2"><form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); run(() => adjustCredits(id, Math.trunc(Number(n))), () => setN("")); }}><input aria-label="Crédits à ajouter ou retirer" title={error ?? undefined} className={`field num h-8 w-20 py-1! text-[13.5px] ${error ? "border-bad!" : ""}`} type="number" value={n} onChange={(e) => setN(e.target.value)} placeholder="±" /><Button small type="submit" disabled={pending || !Number(n)}>Ajuster</Button></form><ActButton small kind={suspended ? "ghost" : "danger"} confirm="Confirmer" action={() => setSuspended(id, !suspended)}>{suspended ? "Réactiver" : "Suspendre"}</ActButton></div>;
}
