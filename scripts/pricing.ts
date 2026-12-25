// Marge brute de chaque offre si tous les crédits sont consommés, au pire coût API par crédit. `npm run pricing`
import { PACKS, PLANS } from "../src/core/plans";
import { EUR_PER_USD, projectCredits, USD_PER_CREDIT, animateUsd, keyframeUsd, type Engine } from "../src/core/pricing";

const eur = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
const net = (price: number) => price - (price * 0.029 + 0.3); // frais de carte : hypothèse haute, à ajuster selon votre contrat Stripe
console.log(`Hypothèses : 1 $ = ${EUR_PER_USD} €, 1 crédit = ${USD_PER_CREDIT} $ de coût API au maximum.\n`);
console.table([...PLANS.filter((p) => p.priceEur).map((p) => ({ nom: p.name, p })), ...PACKS.map((p) => ({ nom: `Pack ${p.credits}`, p }))].map(({ nom, p }) => {
  const cost = p.credits * USD_PER_CREDIT * EUR_PER_USD, n = net(p.priceEur);
  return { Offre: nom, "Prix HT": eur(p.priceEur), Crédits: p.credits, "Coût API max": eur(cost), "Reste après API et carte": eur(n - cost), Marge: `${Math.round(((n - cost) / p.priceEur) * 100)} %` };
}));
const scenes = (n: number) => Array.from({ length: n }, (_, i) => ({ kind: i % 2 ? ("broll" as const) : ("talking" as const), line: "x".repeat(62), target_seconds: 5 }));
console.log("\nCoût d'une vidéo (scènes de 5 s, une sur deux face caméra) :");
console.table((["studio", "natif"] as Engine[]).flatMap((e) => ([1, 3, 6, 12] as const).map((n) => { const s = scenes(n); return { Mode: e === "studio" ? "Voix verrouillée" : "Tout-en-un", Durée: `${n * 5} s`, "Coût API 1080p": `${s.reduce((t, x) => t + keyframeUsd("1080p") + animateUsd(x, "1080p", e), 0).toFixed(2)} $`, Crédits: projectCredits(s, "1080p", e).total }; })));
console.log(`\nCompte gratuit : 60 crédits, soit ${eur(60 * USD_PER_CREDIT * EUR_PER_USD)} de coût API au maximum.`);
