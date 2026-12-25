// ElevenLabs : voix verrouillée du personnage, avec minutage caractère par caractère pour les sous-titres.
// Contrat vérifié sur @elevenlabs/elevenlabs-js 2.86.
import { env } from "../env";
import { RATES } from "../pricing";
import type { Word } from "../schemas";
import { json } from "./http";
import type { Result, Speech, SpeechRequest } from "./types";

const NAME = "ElevenLabs";
const headers = () => ({ "xi-api-key": env.elevenlabs ?? "" });
type Alignment = { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] };

export function toWords(a: Alignment): Word[] {
  const words: Word[] = [];
  let cur: Word | null = null;
  a.characters.forEach((c, i) => {
    if (/\s/.test(c)) { cur = null; return; }
    const s = a.character_start_times_seconds[i] ?? 0, e = a.character_end_times_seconds[i] ?? s;
    if (!cur) words.push((cur = { t: c, s, e }));
    else { cur.t += c; cur.e = e; }
  });
  return words;
}

export async function speak(r: SpeechRequest): Promise<Result<Speech>> {
  const model = env.models.eleven;
  const res = await json<{ audio_base64: string; alignment: Alignment | null }>(NAME,
    `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(r.voiceId)}/with-timestamps?output_format=mp3_44100_128`,
    { headers: headers(), body: { text: r.text, model_id: model, ...(model.includes("multilingual_v2") ? {} : { language_code: r.language.slice(0, 2) }) } });
  return {
    value: { audio: { bytes: Buffer.from(res.audio_base64, "base64"), mime: "audio/mpeg" }, words: res.alignment ? toWords(res.alignment) : null },
    usage: { provider: "elevenlabs", model, operation: "voix", units: r.text.length, unit: "caractères", costUsd: (r.text.length / 1000) * RATES.elevenlabs.per1kChars },
  };
}

export async function listVoices() {
  const r = await json<{ voices: { voice_id: string; name: string; labels?: Record<string, string>; preview_url?: string | null }[] }>(NAME, "https://api.elevenlabs.io/v2/voices?page_size=100", { headers: headers(), timeoutMs: 10_000 });
  return r.voices.map((v) => ({
    provider: "elevenlabs" as const, id: v.voice_id, name: v.name, gender: v.labels?.gender === "male" ? "homme" : v.labels?.gender === "female" ? "femme" : "",
    description: [v.labels?.accent, v.labels?.age, v.labels?.descriptive ?? v.labels?.description].filter(Boolean).join(", "), previewUrl: v.preview_url ?? null,
  }));
}
