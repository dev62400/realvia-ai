import type { Resolution } from "./catalog";

export type Plan = {
  id: string; name: string; priceEur: number; credits: number; pitch: string;
  maxResolution: Resolution; watermark: boolean; characters: number;
};

/** Hypothèses de lancement : voir `npm run pricing` pour la marge de chaque offre. */
export const PLANS: Plan[] = [
  { id: "decouverte", name: "Découverte", priceEur: 0, credits: 0, pitch: "60 crédits offerts à l'inscription, pour juger sur pièce.", maxResolution: "720p", watermark: true, characters: 1 },
  { id: "starter", name: "Starter", priceEur: 29, credits: 450, pitch: "Pour lancer ses premières publicités.", maxResolution: "1080p", watermark: false, characters: 5 },
  { id: "pro", name: "Pro", priceEur: 79, credits: 1300, pitch: "Pour tester plusieurs angles chaque semaine.", maxResolution: "1080p", watermark: false, characters: 25 },
  { id: "business", name: "Business", priceEur: 199, credits: 3400, pitch: "Pour alimenter plusieurs marchés.", maxResolution: "4k", watermark: false, characters: 100 },
  { id: "agence", name: "Agence", priceEur: 499, credits: 9000, pitch: "Pour produire au nom de plusieurs clients.", maxResolution: "4k", watermark: false, characters: 500 },
];
/** Offre des administrateurs de la plateforme : tout inclus, sans crédits. Jamais proposée à la vente. */
export const ADMIN_PLAN: Plan = { id: "admin", name: "Administrateur", priceEur: 0, credits: 0, pitch: "", maxResolution: "4k", watermark: false, characters: 100_000 };
export const planOf = (id: string): Plan => (id === ADMIN_PLAN.id ? ADMIN_PLAN : PLANS.find((p) => p.id === id) ?? PLANS[0]!);

export const PACKS = [
  { id: "p200", credits: 200, priceEur: 15 },
  { id: "p600", credits: 600, priceEur: 39 },
  { id: "p2000", credits: 2000, priceEur: 119 },
] as const;

const order: Resolution[] = ["720p", "1080p", "4k"];
export const allowsResolution = (plan: Plan, r: Resolution) => order.indexOf(r) <= order.indexOf(plan.maxResolution);
/** Un petit serveur ne peut pas monter de grandes images : son plafond passe avant celui de l'offre. */
export const capPlan = (plan: Plan, cap: Resolution | null): Plan => (cap && allowsResolution(plan, cap) ? { ...plan, maxResolution: cap } : plan);
