import { describe, expect, it } from "vitest";
import { frameSize } from "@/core/catalog";
import { checkText } from "@/core/compliance";
import { buildAss, chunk, estimateWords, glue } from "@/core/media/captions";
import { assertPublicUrl, isPrivateIp } from "@/core/net";
import { PACKS, PLANS } from "@/core/plans";
import { animateCredits, animateUsd, keyframeCredits, keyframeUsd, USD_PER_CREDIT, type SceneCostInput } from "@/core/pricing";
import { settingsSchema } from "@/core/schemas";
import { formatPrice, stripHtml } from "@/core/shopify";
import { EUR_PER_USD } from "@/core/pricing";

const level = (t: string, banned: string[] = []) => checkText(t, banned)[0]?.level;

describe("garde-fous des scripts", () => {
  it.each([
    "Je l'ai testé pendant un mois.", "J’ai enfin acheté ce sérum !", "Depuis que je l'utilise, je dors mieux.", "Ma peau est transformée.", "Ce produit a changé ma vie.",
    "Recommandé par les dermatologues.", "Approuvé par des célébrités", "Il guérit l'eczéma.", "En tant que cliente, je confirme.", "I've been using it for weeks.", "Doctor-recommended formula.",
  ])("bloque « %s »", (t) => expect(level(t)).toBe("block"));
  it.each([
    "Vous cherchez un sac qui tient toute la journée ?", "Sa poche intérieure ferme à clé.", "Trois gestes, et votre peau respire.", "Une cure de couleur pour le salon.", "On l'utilise en deux minutes.", "Découvrez-le sur notre boutique.",
  ])("laisse passer « %s »", (t) => expect(level(t)).toBeUndefined());
  it("signale les superlatifs sans bloquer", () => expect(level("Le meilleur mixeur du marché")).toBe("warn"));
  it("applique les mots interdits de la marque", () => expect(level("Un prix discount", ["Discount"])).toBe("block"));
});

describe("coûts et marges", () => {
  const line = "x".repeat(70);
  const cases: SceneCostInput[] = [{ kind: "talking", line, target_seconds: 4 }, { kind: "talking", line: "Oui.", target_seconds: 2 }, { kind: "broll", line, target_seconds: 5 }, { kind: "broll", line: "", target_seconds: 15 }, { kind: "talking", line: "x".repeat(220), target_seconds: 15 }];
  it("les crédits couvrent toujours le coût API", () => {
    for (const r of ["720p", "1080p", "4k"] as const) {
      expect(keyframeCredits(r) * USD_PER_CREDIT).toBeGreaterThanOrEqual(keyframeUsd(r));
      for (const e of ["studio", "natif"] as const) for (const s of cases) expect(animateCredits(s, r, e) * USD_PER_CREDIT).toBeGreaterThanOrEqual(animateUsd(s, r, e));
    }
  });
  it("chaque offre et chaque pack garde au moins 60 % de marge brute, crédits entièrement consommés", () => {
    for (const p of [...PLANS.filter((x) => x.priceEur), ...PACKS]) expect(1 - (p.credits * USD_PER_CREDIT * EUR_PER_USD) / p.priceEur).toBeGreaterThan(0.6);
  });
});

describe("sous-titres", () => {
  const settings = settingsSchema.parse({ price: "29 €", comparePrice: "45 €", offer: "{\\pos(0,0)}Offert" });
  it("garde la ponctuation française avec le mot précédent", () => expect(glue(estimateWords("Prêt à tester ?", 0, 2)).at(-1)!.t).toBe("tester\u00a0?"));
  it("coupe en groupes courts sans perdre de mot", () => {
    const w = estimateWords("Voici un petit objet très pratique, que vous allez garder sur vous toute la journée.", 0, 6), g = chunk(w);
    expect(g.flat()).toEqual(w);
    expect(Math.max(...g.map((x) => x.length))).toBeLessThanOrEqual(4);
  });
  it("empêche le texte de l'utilisateur d'ouvrir une balise ASS", () => {
    const ass = buildAss({ w: 1080, h: 1920, words: [{ t: "{\\fs900}Salut", s: 0, e: 1 }], duration: 3, lastSceneStart: 1, settings, language: "fr", watermark: false, disclose: "video" });
    expect(ass).not.toContain("\\fs900");
    expect(ass).not.toContain("\\pos(0,0)");
  });
  it.each([["fr", "Vidéo générée par IA"], ["de", "KI-generiertes Video"]])("incruste la mention IA (%s) même sans sous-titres", (language, text) =>
    expect(buildAss({ w: 1080, h: 1920, words: [], duration: 3, lastSceneStart: 0, settings: { ...settings, captions: "aucun" }, language, watermark: false, disclose: "video" })).toContain(text));
  it("calcule des dimensions paires", () => { for (const f of ["9:16", "4:5", "1:1", "16:9"] as const) for (const r of ["720p", "1080p", "4k"] as const) { const { w, h } = frameSize(f, r); expect([w % 2, h % 2]).toEqual([0, 0]); } });
});

describe("import de fiches produit", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1"])("refuse %s", (ip) => expect(isPrivateIp(ip)).toBe(true));
  it.each(["8.8.8.8", "2606:4700::1111"])("accepte %s", (ip) => expect(isPrivateIp(ip)).toBe(false));
  it.each(["http://shop.com", "https://localhost/x", "https://127.0.0.1/", "https://[::1]/", "https://a:b@shop.com", "https://shop.com:8443", "https://db.internal/", "file:///etc/passwd"])("refuse l'adresse %s", (u) => expect(() => assertPublicUrl(u)).toThrow());
  it("nettoie la description", () => expect(stripHtml("<style>x{}</style><p>Coton &amp; lin</p><ul><li>Lavable</li></ul>")).toBe("Coton & lin\nLavable"));
  it("formate les prix", () => { expect(formatPrice("29.90", "EUR")).toBe("29,90 €"); expect(formatPrice("30.00", null)).toBe("30 €"); });
});

describe("clé Google gratuite", () => {
  it("n'ouvre que les textes, jamais un moteur payant", async () => {
    const { capabilities, image, listVoices } = await import("@/core/providers");
    const keep = { ...process.env };
    Object.assign(process.env, { GEMINI_TEXT_ONLY: "1", FAL_KEY: "", ELEVENLABS_API_KEY: "" });
    try {
      expect(capabilities()).toMatchObject({ text: true, textOnly: true, image: false, engines: [], ready: false });
      expect(() => image({ prompt: "x", refs: [], aspect: "9:16", size: "1K" })).toThrow();
      expect((await listVoices()).filter((v) => v.provider === "google")).toHaveLength(0);
    } finally { delete process.env.GEMINI_TEXT_ONLY; Object.assign(process.env, keep); }
  });
});

it("un petit serveur plafonne la résolution, sans jamais élargir une offre", async () => {
  const { ADMIN_PLAN, capPlan, planOf } = await import("@/core/plans");
  expect(capPlan(ADMIN_PLAN, "720p").maxResolution).toBe("720p");
  expect(capPlan(planOf("decouverte"), "1080p").maxResolution).toBe("720p");
  expect(capPlan(ADMIN_PLAN, null).maxResolution).toBe("4k");
});

it("le mode personnel, où tout compte est administrateur, ne s'active jamais avec une base en ligne", async () => {
  const { env } = await import("@/core/env"), { browserUrl } = await import("@/core/db");
  const keep = { ...process.env };
  try {
    Object.assign(process.env, { REALVIA_PERSO: "1", NEXT_PUBLIC_SUPABASE_URL: "https://abc.supabase.co" });
    expect(env.personal).toBe(false);
    expect(browserUrl("https://abc.supabase.co/x")).toBe("https://abc.supabase.co/x");
    process.env.NEXT_PUBLIC_SUPABASE_URL = "http://127.0.0.1:54321";
    expect(env.personal).toBe(true);
    expect(browserUrl("http://127.0.0.1:54321/storage/v1/object/sign/a?token=b")).toBe("/sb/storage/v1/object/sign/a?token=b");
    delete process.env.REALVIA_PERSO;
    expect(env.personal).toBe(false);
  } finally { delete process.env.REALVIA_PERSO; Object.assign(process.env, keep); }
});

it("seul le site peut réveiller le montage à la demande", async () => {
  const { isWorkerCall, workerAuth } = await import("@/core/kick");
  expect(isWorkerCall(workerAuth())).toBe(true);
  for (const bad of [null, "", "Bearer ", `${workerAuth()}x`, workerAuth().replace(/.$/, "z")]) expect(isWorkerCall(bad)).toBe(false);
});

it("un sous-titre ne mélange jamais deux scènes", () => {
  const words = [{ t: "au", s: 0, e: 1 }, { t: "choix", s: 1, e: 2, z: 2.1 }, { t: "Composez", s: 2.2, e: 3 }, { t: "?", s: 3, e: 3.1, z: 4 }];
  expect(chunk(glue(words)).map((g) => g.map((w) => w.t).join(" "))).toEqual(["au choix", "Composez\u00a0?"]);
  const ass = buildAss({ w: 1080, h: 1920, words: words.slice(0, 2), duration: 6, lastSceneStart: 0, settings: settingsSchema.parse({}), language: "fr", watermark: false, disclose: false });
  expect(ass).toContain("0:00:02.10,Cap");
});

describe("texte lu par les voix libres", () => {
  it("écrit les prix, pourcentages et nombres en toutes lettres", async () => {
    const { sentences, spokenText } = await import("@/core/spoken");
    expect(spokenText("Il est à 29,90 €, dès 50€ d'achat.", "fr")).toBe("Il est à vingt-neuf euros quatre-vingt-dix, dès cinquante euros d'achat.");
    expect(spokenText("1 250 € les 100 pièces, soit -20 % 🎁", "fr")).toBe("mille deux cent cinquante euros les cent pièces, soit moins vingt pour cent");
    expect(spokenText("Lot revendeur – 50 coffrets « au choix »", "fr")).toBe("Lot revendeur, cinquante coffrets au choix");
    expect(spokenText("Only €1,299.50 & free", "en")).toMatch(/one thousand two hundred ninety-nine euros? and fifty cents & free/);
    for (const l of ["en", "es", "de", "it", "pt", "nl", "pl"]) expect(spokenText("29,90 € 20 % 3", l)).not.toMatch(/[\d€%]/);
    expect(sentences("Un. Deux ! Trois ?", 12)).toEqual(["Un. Deux !", "Trois ?"]);
  });
});
