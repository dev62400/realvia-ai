import { assertPublicUrl, fetchPublic } from "./net";

export type Imported = { name: string; description: string; price: string | null; compareAt: string | null; currency: string | null; images: string[]; url: string };

export const stripHtml = (h: string) => h.replace(/<(style|script)[\s\S]*?<\/\1>/gi, " ").replace(/<\/(p|li|h\d|div)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
  .replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();

/** Lit une fiche produit Shopify publique via son flux JSON, sans clé ni installation d'application. */
export async function importShopify(raw: string): Promise<Imported> {
  const u = assertPublicUrl(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`);
  const handle = u.pathname.match(/\/products\/([^/]+)/)?.[1]?.replace(/\.(js|json)$/, "");
  if (!handle) throw new Error("Collez le lien d'une fiche produit Shopify (il contient « /products/ »).");
  let p: { title: string; body_html?: string; variants?: { price?: string; compare_at_price?: string; price_currency?: string }[]; images?: { src: string }[] };
  try {
    const { bytes } = await fetchPublic(`${u.origin}/products/${handle}.json`, { maxBytes: 3_000_000, accept: "application/json" });
    p = JSON.parse(bytes.toString("utf8")).product;
    if (!p?.title) throw new Error();
  } catch (e) {
    const why = e instanceof Error && /répondu|publique|volumineux/.test(e.message) ? ` ${e.message}` : "";
    throw new Error(`Impossible de lire cette fiche produit Shopify.${why} Ajoutez vos photos à la main.`);
  }
  const v = p.variants?.[0];
  const clean = (x?: string | null) => (x && Number(x) > 0 ? String(x) : null);
  return { name: p.title.slice(0, 160), description: stripHtml(p.body_html ?? "").slice(0, 6000), price: clean(v?.price), compareAt: clean(v?.compare_at_price), currency: v?.price_currency || null, images: (p.images ?? []).map((i) => i.src).slice(0, 6), url: `${u.origin}/products/${handle}` };
}

export function formatPrice(price: string | null, currency: string | null, locale = "fr-FR"): string {
  if (!price) return "";
  const n = Number(price.replace(",", "."));
  if (!Number.isFinite(n)) return price;
  try { return new Intl.NumberFormat(locale, { style: "currency", currency: currency || "EUR", minimumFractionDigits: n % 1 ? 2 : 0 }).format(n).replace(/\u202f|\u00a0/g, " "); } catch { return price; }
}
