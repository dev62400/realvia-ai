"use client";
import { Button, Empty } from "@/components/ui";
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <main className="mx-auto max-w-[560px] px-5 py-24"><Empty title="Cette page n'a pas pu s'afficher" text="Vos créations sont enregistrées. Réessayez dans un instant."><Button kind="primary" onClick={reset}>Réessayer</Button></Empty></main>;
}
