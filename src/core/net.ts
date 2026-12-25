import { lookup } from "node:dns";
import { isIP, type LookupFunction } from "node:net";
import { Agent, EnvHttpProxyAgent, fetch as ufetch } from "undici";

/** Vrai pour toute adresse qui n'est pas publique (boucle locale, réseaux privés, métadonnées cloud…). */
export function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const s = ip.toLowerCase();
    const mapped = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIp(mapped[1]!);
    return !/^[23]/.test(s) || s.startsWith("2001:db8") || s.startsWith("2002:");  // seul 2000::/3 est public
  }
  const [a, b] = ip.split(".").map(Number) as [number, number];
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

// Le contrôle se fait au moment de la connexion : un DNS qui change entre-temps ne passe pas.
const guarded: LookupFunction = (host, options, cb) =>
  lookup(host, { ...options, all: true }, (err, addrs) => {
    if (err) return cb(err, "", 0);
    if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) return cb(new Error("Adresse non publique refusée"), "", 0);
    if (options.all) return (cb as unknown as (e: null, a: typeof addrs) => void)(null, addrs);
    cb(null, addrs[0]!.address, addrs[0]!.family);
  });
const dispatcher = process.env.HTTPS_PROXY || process.env.https_proxy ? new EnvHttpProxyAgent() : new Agent({ connect: { lookup: guarded } });

export function assertPublicUrl(raw: string): URL {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("Adresse invalide."); }
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (u.protocol !== "https:" || u.username || u.port) throw new Error("Utilisez une adresse https:// classique.");
  if (isIP(host) || !host.includes(".") || /\.(local|internal|localhost|lan|home|corp)$/.test(host)) throw new Error("Cette adresse n'est pas publique.");
  return u;
}

/** Récupère une ressource choisie par l'utilisateur : https public, redirections revérifiées, taille plafonnée. */
export async function fetchPublic(raw: string, o: { maxBytes: number; accept?: string }): Promise<{ bytes: Buffer; type: string; url: string }> {
  let url = assertPublicUrl(raw);
  for (let hop = 0; hop < 4; hop++) {
    const res = await ufetch(url, { dispatcher, redirect: "manual", headers: { accept: o.accept ?? "*/*", "user-agent": "Mozilla/5.0 (compatible; ProductImport/1.0)" }, signal: AbortSignal.timeout(15_000) });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = assertPublicUrl(new URL(res.headers.get("location")!, url).href);
      await res.body?.cancel();
      continue;
    }
    if (!res.ok || !res.body) throw new Error(`La page a répondu ${res.status}.`);
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const p of res.body) {
      size += p.length;
      if (size > o.maxBytes) throw new Error("Fichier trop volumineux.");
      parts.push(p);
    }
    return { bytes: Buffer.concat(parts), type: res.headers.get("content-type") ?? "", url: url.href };
  }
  throw new Error("Trop de redirections.");
}
