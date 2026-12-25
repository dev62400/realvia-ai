import { DISCLOSURE, VOICE_DISCLOSURE } from "../compliance";
import type { Settings, Word } from "../schemas";

/** Répartit les mots sur la durée parlée, au prorata de leur longueur, avec un temps mort après la ponctuation. */
export function estimateWords(text: string, start: number, end: number): Word[] {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  const weight = (w: string) => w.length + 1.5 + (/[.!?…]$/.test(w) ? 5 : /[,;:]$/.test(w) ? 2.5 : 0);
  const total = parts.reduce((n, w) => n + weight(w), 0) || 1;
  let t = start;
  return parts.map((w) => {
    const d = ((end - start) * weight(w)) / total;
    const word = { t: w, s: t, e: t + d * (w.length / weight(w)) + 0.04 };
    t += d;
    return word;
  });
}

/** La ponctuation isolée du français (« ? », « ! ») reste collée au mot précédent. */
export function glue(words: Word[]): Word[] {
  return words.reduce<Word[]>((out, w) => {
    const prev = out.at(-1);
    if (prev && prev.z === undefined && !/[\p{L}\p{N}]/u.test(w.t)) out[out.length - 1] = { t: `${prev.t}\u00a0${w.t}`, s: prev.s, e: w.e, ...(w.z !== undefined ? { z: w.z } : {}) };
    else out.push(w);
    return out;
  }, []);
}

/** Groupes courts, lisibles en un coup d'œil, coupés à la ponctuation. */
export function chunk(words: Word[], maxChars = 18, maxWords = 4): Word[][] {
  const out: Word[][] = [];
  let cur: Word[] = [];
  for (const w of words) {
    const len = cur.reduce((n, x) => n + x.t.length + 1, 0) + w.t.length;
    const prev = cur.at(-1);
    if (prev && (prev.z !== undefined || len > maxChars || cur.length >= maxWords || /[.!?…:;]$/.test(prev.t) || w.s - prev.e > 0.6)) { out.push(cur); cur = []; }
    cur.push(w);
  }
  if (cur.length) out.push(cur);
  return out;
}

const time = (s: number) => {
  const cs = Math.max(0, Math.round(s * 100));
  return `${Math.floor(cs / 360000)}:${String(Math.floor(cs / 6000) % 60).padStart(2, "0")}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}`;
};
const color = (hex: string) => `&H${hex.slice(5, 7)}${hex.slice(3, 5)}${hex.slice(1, 3)}&`.toUpperCase();
/** Le texte utilisateur ne doit jamais pouvoir ouvrir une balise ASS. */
const safe = (s: string) => s.replace(/[{}\\]/g, "").replace(/[\r\n]+/g, " ");
const luminance = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).reduce((n, c, i) => n + c * [0.299, 0.587, 0.114][i]!, 0);
const inkOn = (hex: string) => (luminance(hex) > 0.6 ? "&H141114&" : "&HFFFFFF&");

function rounded(w: number, h: number, r: number): string {
  const [W, H, R] = [w, h, Math.min(r, h / 2)].map(Math.round) as [number, number, number];
  return `m ${R} 0 l ${W - R} 0 b ${W} 0 ${W} 0 ${W} ${R} l ${W} ${H - R} b ${W} ${H} ${W} ${H} ${W - R} ${H} l ${R} ${H} b 0 ${H} 0 ${H} 0 ${H - R} l 0 ${R} b 0 0 0 0 ${R} 0`;
}
const textWidth = (s: string, size: number) => [...s].reduce((n, c) => n + (/[iIl.,:!' ]/.test(c) ? 0.3 : /[mwMW€%]/.test(c) ? 0.9 : /[A-Z0-9]/.test(c) ? 0.68 : 0.58), 0) * size;

/** Ce qui est de synthèse dans la vidéo, et doit donc être signalé. */
export type Disclosure = false | "video" | "voix";
export function buildAss(o: { w: number; h: number; words: Word[]; duration: number; lastSceneStart: number; settings: Settings; language: string; watermark: boolean; disclose: Disclosure }): string {
  const { w, h, settings: s } = o;
  const u = Math.min(w, h) / 1080;                         // unité relative au petit côté
  const wide = w > h;
  const size = Math.round((s.captions === "sobre" ? 50 : 78) * u);
  const y = Math.round(h * { bas: wide ? 0.86 : 0.735, centre: 0.55, haut: 0.2 }[s.captionPosition]);
  const accent = color(s.accent);
  const ev: string[] = [];
  const add = (layer: number, a: number, b: number, style: string, text: string) => { if (b - a > 0.01) ev.push(`Dialogue: ${layer},${time(a)},${time(b)},${style},,0,0,0,,${text}`); };

  if (s.captions !== "aucun") {
    const sober = s.captions === "sobre";
    const groups = chunk(glue(o.words), sober ? (wide ? 46 : 32) : wide ? 26 : 18, sober ? 8 : 4);
    groups.forEach((g, gi) => {
      const from = g[0]!.s;
      const next = groups[gi + 1]?.[0]?.s ?? o.duration;
      const to = Math.min(next, g.at(-1)!.e + 0.45, g.at(-1)!.z ?? Infinity);
      const label = (t: string) => safe(sober ? t : t.toLocaleUpperCase(o.language));
      if (sober) return add(2, from, to, "Cap", `{\\an5\\pos(${w / 2},${y})\\fad(90,60)}${g.map((x) => label(x.t)).join(" ")}`);
      g.forEach((active, i) => {
        const a = i === 0 ? from : active.s;
        const b = i === g.length - 1 ? to : g[i + 1]!.s;
        const line = g.map((x, k) => {
          if (k !== i) return `{\\r}${label(x.t)}`;
          return s.captions === "impact"
            ? `{\\1c${accent}\\fscx100\\fscy100\\t(0,70,\\fscx110\\fscy110)\\t(70,150,\\fscx104\\fscy104)}${label(x.t)}`
            : `{\\3c${accent}\\1c${inkOn(s.accent)}\\bord${Math.round(17 * u)}\\shad0}${label(x.t)}`;
        }).join("{\\r} ");
        add(2, a, b, "Cap", `{\\an5\\pos(${w / 2},${y})}${line}`);
      });
    });
  }

  const m = Math.round(40 * u);
  const [corner, dx, dy] = s.disclosurePosition === "haut-droite" ? [9, w - m, m] : s.disclosurePosition === "bas-gauche" ? [1, m, h - m] : [7, m, m];
  if (o.disclose) add(4, 0, o.duration, "Mention", `{\\an${corner}\\pos(${dx},${dy})}${(o.disclose === "voix" ? VOICE_DISCLOSURE : DISCLOSURE)[o.language] ?? (o.disclose === "voix" ? VOICE_DISCLOSURE : DISCLOSURE).en}`);
  if (o.watermark) add(4, 0, o.duration, "Mention", `{\\an5\\pos(${w / 2},${Math.round(h * 0.42)})\\fs${Math.round(64 * u)}\\alpha&H90&\\b1}REALVIA AI · ESSAI`);

  if (s.price || s.offer) {
    const from = s.offerTiming === "toujours" ? 0.3 : Math.min(o.lastSceneStart + 0.15, Math.max(0, o.duration - 2));
    const top = safe(s.offer), price = safe(s.price), old = safe(s.comparePrice);
    const ps = Math.round(84 * u), os = Math.round(38 * u), cs = Math.round(42 * u);
    const priceW = price ? textWidth(price, ps) : 0, oldW = price && old ? textWidth(old, cs) + 22 * u : 0;
    const pad = 38 * u;
    const bw = Math.round(Math.max(priceW + oldW, top ? textWidth(top, os) : 0) + pad * 2);
    const bh = Math.round((top ? os * 1.35 : 0) + (price ? ps * 1.12 : 0) + pad * 1.1);
    const x = Math.round((w - bw) / 2), by = Math.round(h * (wide ? 0.09 : 0.125));
    const slide = (px: number, py: number) => `\\move(${px},${py - Math.round(36 * u)},${px},${py},0,220)\\fad(160,160)`;
    const ink = inkOn(s.accent);
    add(3, from, o.duration, "Mention", `{\\an7${slide(x, by)}\\bord0\\shad0\\1c${accent}\\1a&H00&\\p1}${rounded(bw, bh, 26 * u)}`);
    let cy = by + pad * (price ? 0.55 : 0.72);
    if (top) { add(4, from, o.duration, "Offre", `{\\an8${slide(w / 2, Math.round(cy))}\\1c${ink}\\fs${os}}${top}`); cy += os * 1.35; }
    if (price) add(4, from, o.duration, "Offre", `{\\an8${slide(w / 2, Math.round(cy))}\\1c${ink}\\fs${ps}}${price}${old ? `{\\fs${cs}\\1a&H50&}  {\\s1}${old}` : ""}`);
  }

  const cap = s.captions === "sobre" ? `1,0,0,0,100,100,0,0,1,${Math.round(3 * u)},${Math.round(3 * u)}` : `1,0,0,0,100,100,0,0,1,${Math.round(8 * u)},${Math.round(3 * u)}`;
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Inter,${size},&H00FFFFFF,&H00FFFFFF,&H00100E10,&H80000000,${cap},5,${Math.round(w * 0.07)},${Math.round(w * 0.07)},0,1
Style: Offre,Inter,${Math.round(60 * u)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,8,0,0,0,1
Style: Mention,Inter,${Math.round(33 * u)},&H00FFFFFF,&H00FFFFFF,&H70000000,&H00000000,0,0,0,0,100,100,0,0,1,${Math.max(1, Math.round(2 * u))},0,7,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${ev.join("\n")}
`;
}
