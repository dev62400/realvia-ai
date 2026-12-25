"use client";
import { useRouter } from "next/navigation";
import type { VoiceOption } from "@/core/providers";
import { CharacterForm } from "./character-form";
import { ProductForm } from "./product-form";

export function NewCharacter({ voices }: { voices: VoiceOption[] }) { const r = useRouter(); return <div className="max-w-3xl"><CharacterForm voices={voices} onCreated={() => r.push("/app/personnages")} /></div>; }
export function NewProduct() { const r = useRouter(); return <div className="max-w-2xl"><ProductForm onCreated={(id) => r.push(`/app/produits/${id}`)} /></div>; }
