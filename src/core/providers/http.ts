import { ProviderError } from "./types";

type Init = { method?: string; headers?: Record<string, string>; body?: unknown; timeoutMs?: number };

async function send(name: string, url: string, init: Init): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: init.method ?? (init.body === undefined ? "GET" : "POST"),
      headers: { ...(init.body === undefined ? {} : { "content-type": "application/json" }), ...init.headers },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(init.timeoutMs ?? 120_000),
    });
  } catch (e) {
    throw new ProviderError(`${name} ne répond pas.`, true, e instanceof Error ? e.message : String(e), true);
  }
  if (res.ok) return res;
  const detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 600);
  const s = res.status;
  if (s === 401 || s === 403 || /API_KEY_INVALID/.test(detail)) throw new ProviderError(`Accès refusé par ${name} : clé absente, invalide ou sans droits.`, false, detail);
  if (s === 402 || /insufficient (?:credit|balance|fund)|exhausted balance|user is locked/i.test(detail)) throw new ProviderError(`Crédit épuisé chez ${name}.`, false, detail);
  if (s === 429) throw new ProviderError(`${name} est saturé.`, true, detail, true);
  if (/safety|policy|prohibited|moderation|sensitive/i.test(detail)) throw new ProviderError("Contenu refusé par les règles du moteur. Modifiez le texte ou l'image.", false, detail);
  throw new ProviderError(`${name} a renvoyé une erreur ${s}.`, s >= 500 || s === 408, detail, s >= 500 || s === 408);
}

export async function json<T = any>(name: string, url: string, init: Init = {}): Promise<T> {
  return (await (await send(name, url, init)).json()) as T;
}

/** Télécharge un résultat. L'hôte doit être attendu : une réponse altérée ne peut pas nous faire appeler n'importe quoi. */
export async function download(name: string, url: string, hosts: RegExp, headers: Record<string, string> = {}): Promise<Buffer> {
  const u = new URL(url);
  if (u.protocol !== "https:" || !hosts.test(u.hostname)) throw new ProviderError(`${name} a renvoyé une adresse inattendue.`, false, u.hostname);
  return Buffer.from(await (await send(name, url, { headers, timeoutMs: 300_000 })).arrayBuffer());
}

export const dataUri = (m: { bytes: Buffer; mime: string }) => `data:${m.mime};base64,${m.bytes.toString("base64")}`;
