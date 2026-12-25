import type { Format, Resolution } from "../catalog";
import type { Word } from "../schemas";

export type Media = { bytes: Buffer; mime: string };

/** Ce qu'un appel a réellement consommé, enregistré dans api_calls. */
export type Usage = { provider: string; model: string; operation: string; units: number; unit: string; costUsd: number };
export type Result<T> = { value: T; usage: Usage };

/** Référence d'une tâche vidéo longue, persistée pour pouvoir la reprendre sans la repayer. */
export type VideoTask = { provider: "google" | "fal" | "sandbox"; id: string; model: string; usage: Usage; meta?: Record<string, string> };
export type VideoPoll = { state: "running" } | { state: "done"; video: Buffer };

export type ImageRequest = { prompt: string; refs: Media[]; aspect: string; size: "1K" | "2K" };
export type SpeechRequest = { text: string; voiceId: string; language: string; direction: string };
export type Speech = { audio: Media; words: Word[] | null };
export type ClipRequest = { prompt: string; image: Media; seconds: number; format: Format; resolution: Resolution };

/**
 * Erreur fournisseur. `retryable` décide d'une relance ; `userMessage` est affichable tel quel.
 * `transient` : la communication a échoué, pas la tâche. Une vidéo déjà payée doit alors être reprise, jamais relancée.
 */
export class ProviderError extends Error {
  constructor(public userMessage: string, public retryable: boolean, detail = "", public transient = false) {
    super(detail ? `${userMessage} (${detail})` : userMessage);
    this.name = "ProviderError";
  }
}
