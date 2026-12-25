import * as de from "n2words/de-DE";
import * as en from "n2words/en-US";
import * as es from "n2words/es-ES";
import * as fr from "n2words/fr-FR";
import * as it from "n2words/it-IT";
import * as nl from "n2words/nl-NL";
import * as pl from "n2words/pl-PL";
import * as pt from "n2words/pt-PT";

const N: Record<string, { toCardinal: (v: string) => string; toCurrency: (v: string, o: never) => string }> = { de, en, es, fr, it, nl, pl, pt } as never;
const MINUS: Record<string, string> = { fr: "moins", en: "minus", es: "menos", de: "minus", it: "meno", pt: "menos", nl: "min", pl: "minus" };
const PERCENT: Record<string, string> = { fr: "pour cent", en: "percent", es: "por ciento", de: "Prozent", it: "per cento", pt: "por cento", nl: "procent", pl: "procent" };

/** Texte tel qu'il doit être lu : les voix libres avalent les prix et les chiffres écrits en symboles. Les sous-titres gardent l'original. */
export function spokenText(text: string, lang: string): string {
  const n = N[lang] ?? N.en!;
  const card = (v: string) => { try { return n.toCardinal(v); } catch { return v; } };
  const money = (whole: string, cents: string | undefined, currency: "EUR" | "USD") => {
    const c = cents && Number(cents) ? cents.padEnd(2, "0") : "";
    if (lang === "pl") return `${card(whole)} ${currency === "EUR" ? "euro" : "dolarów"}${c ? ` ${card(String(Number(c)))}` : ""}`;
    try {
      const said = n.toCurrency(c ? `${whole}.${c}` : whole, { currency } as never);
      return lang === "fr" ? said.replace(/ et (.+?) centimes?$/, " $1").replace(/ et (.+?) cents?$/, " $1") : said;
    } catch { return `${card(whole)} ${currency === "EUR" ? "euros" : "dollars"}`; }
  };
  const thousands = lang === "en" ? /(\d),(?=\d{3}(?!\d))/g : /(\d)[ \u00a0\u202f.](?=\d{3}(?!\d))/g;
  return text
    .replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, " ")
    .replace(thousands, "$1")
    .replace(/(^|\s)[-−](?=\d)/g, `$1${MINUS[lang] ?? "minus"} `)
    .replace(/(\d+)(?:[.,](\d{1,2}))?\s?(€|\$|euros?\b|EUR\b)/gi, (_, w, c, s) => money(w, c, s === "$" ? "USD" : "EUR"))
    .replace(/(€|\$)\s?(\d+)(?:[.,](\d{1,2}))?(?!\d)/g, (_, s, w, c) => money(w, c, s === "$" ? "USD" : "EUR"))
    .replace(/(\d+(?:[.,]\d+)?)\s?%/g, (_, v) => `${card(v.replace(",", "."))} ${PERCENT[lang] ?? PERCENT.en}`)
    .replace(/\d+(?:[.,]\d+)?/g, (v) => (v.length > 12 ? v : card(v.replace(",", "."))))
    .replace(/\s*[–—|/•]\s*/g, ", ").replace(/[«»"“”]/g, "").replace(/&/g, lang === "fr" ? " et " : " & ")
    .replace(/\s+([,.])/g, "$1").replace(/\s+/g, " ").trim();
}

/** Morceaux courts, coupés aux phrases, pour que chaque calcul reste rapide. */
export function sentences(text: string, max = 260): string[] {
  const out: string[] = [];
  for (const part of text.match(/[^.!?…]+[.!?…]*\s*/g) ?? [text]) {
    if (out.length && (out.at(-1)! + part).length <= max) out[out.length - 1] += part; else out.push(part);
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
