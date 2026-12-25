// Catalogue produit : tout ce que l'utilisateur peut choisir.
// `label` est affiché ; `prompt` (anglais) est envoyé aux moteurs visuels.
export type Option = { id: string; label: string; prompt: string; hint?: string };
const o = (id: string, label: string, prompt: string, hint?: string): Option => ({ id, label, prompt, hint });

export const STYLES = [
  o("ugc", "UGC naturel", "casual authentic user-generated content filmed on a phone, unpolished framing", "Téléphone à la main, ton spontané"),
  o("tiktok", "Influenceur TikTok", "energetic TikTok creator video, fast pace, direct eye contact, phone framing", "Rythme rapide, regard caméra"),
  o("unboxing", "Unboxing", "unboxing video, hands opening the package, reveal moment", "Ouverture et révélation"),
  o("demo", "Démonstration produit", "hands-on product demonstration, clear view of how the product is used", "Le produit en action"),
  o("premium", "Publicité premium", "high-end commercial, controlled soft key light, shallow depth of field, elegant", "Lumière et cadre soignés"),
  o("facecam", "Face caméra", "talking-head video, steady selfie framing, eye contact", "Présentation directe"),
  o("humour", "Humoristique", "light comedic video, expressive reactions, playful timing", "Réactions et second degré"),
  o("storytelling", "Storytelling", "narrative short film feel, emotional progression, natural light", "Une petite histoire"),
  o("promo", "Promotionnelle", "dynamic promotional spot, product prominent in frame", "Offre et prix en avant"),
  o("lifestyle", "Lifestyle", "aspirational everyday lifestyle footage, candid moments", "Le produit au quotidien"),
  o("magasin", "Présentation en magasin", "in-store presentation next to shelves, retail lighting", "En rayon"),
  o("podcast", "Format podcast", "podcast set, seated, microphone on a boom arm, soft studio light", "Micro et conversation"),
];

export const TONES = [
  o("naturel", "Naturel", "relaxed and conversational"),
  o("professionnel", "Professionnel", "clear, composed and credible"),
  o("dynamique", "Dynamique", "upbeat and energetic"),
  o("humoristique", "Humoristique", "playful, with light humour"),
  o("luxe", "Luxe", "calm, refined and understated"),
  o("familier", "Familier", "warm, like talking to a friend"),
  o("persuasif", "Persuasif", "confident and convincing"),
];

export const ENVIRONMENTS = [
  o("chambre", "Chambre", "a lived-in bedroom with unmade linen bedding and morning window light"),
  o("salle-de-bain", "Salle de bain", "a real bathroom with a mirror, tiles and soft daylight"),
  o("cuisine", "Cuisine", "a home kitchen with a wooden worktop and daylight from a side window"),
  o("salon", "Salon moderne", "a modern living room with a sofa, plants and large windows"),
  o("voiture", "Voiture à l'arrêt", "the driver seat of a parked car, engine off, seatbelt off, daylight through the windscreen"),
  o("rue", "Rue", "a quiet city street in daylight with softly blurred passers-by"),
  o("magasin", "Magasin", "a tidy retail shop aisle with unbranded shelves"),
  o("studio", "Studio professionnel", "a professional studio with a seamless backdrop and softbox lighting"),
  o("bureau", "Bureau", "a bright office desk with a laptop and natural light"),
  o("sport", "Salle de sport", "a gym with equipment in the background and overhead lighting"),
  o("luxe", "Décor luxueux", "a luxurious interior with marble, brass details and warm evening light"),
];

export const DURATIONS = [5, 10, 15, 30, 60] as const;
export type Duration = (typeof DURATIONS)[number];
export const SCENES_FOR: Record<Duration, number> = { 5: 1, 10: 2, 15: 3, 30: 5, 60: 9 };

export const FORMATS = [
  { id: "9:16", label: "9:16", hint: "TikTok, Reels, Snapchat, Shorts" },
  { id: "4:5", label: "4:5", hint: "Fil Instagram" },
  { id: "1:1", label: "1:1", hint: "Facebook, Instagram" },
  { id: "16:9", label: "16:9", hint: "YouTube" },
] as const;
export type Format = (typeof FORMATS)[number]["id"];

export const RESOLUTIONS = ["720p", "1080p", "4k"] as const;
export type Resolution = (typeof RESOLUTIONS)[number];

export function frameSize(format: Format, res: Resolution): { w: number; h: number } {
  const s = { "720p": 720, "1080p": 1080, "4k": 2160 }[res];
  if (format === "9:16") return { w: s, h: (s * 16) / 9 };
  if (format === "4:5") return { w: s, h: (s * 5) / 4 };
  if (format === "16:9") return { w: (s * 16) / 9, h: s };
  return { w: s, h: s };
}

export const LANGUAGES = [
  { id: "fr", label: "Français", bcp47: "fr-FR", english: "French" },
  { id: "en", label: "Anglais", bcp47: "en-US", english: "English" },
  { id: "es", label: "Espagnol", bcp47: "es-ES", english: "Spanish" },
  { id: "de", label: "Allemand", bcp47: "de-DE", english: "German" },
  { id: "it", label: "Italien", bcp47: "it-IT", english: "Italian" },
  { id: "pt", label: "Portugais", bcp47: "pt-BR", english: "Portuguese" },
  { id: "nl", label: "Néerlandais", bcp47: "nl-NL", english: "Dutch" },
  { id: "pl", label: "Polonais", bcp47: "pl-PL", english: "Polish" },
] as const;
export type Language = (typeof LANGUAGES)[number]["id"];
export const language = (id: string) => LANGUAGES.find((l) => l.id === id) ?? LANGUAGES[0];

// Personnages ---------------------------------------------------------------
export const CHARACTER = {
  gender: [o("femme", "Femme", "woman"), o("homme", "Homme", "man")],
  skin: [
    o("tres-claire", "Très claire", "very fair skin"), o("claire", "Claire", "fair skin"), o("medium", "Médium", "medium skin tone"),
    o("mate", "Mate", "olive skin"), o("brune", "Brune", "brown skin"), o("foncee", "Foncée", "dark brown skin"), o("tres-foncee", "Très foncée", "deep dark skin"),
  ],
  build: [o("mince", "Mince", "slim build"), o("moyenne", "Moyenne", "average build"), o("athletique", "Athlétique", "athletic build"), o("ronde", "Ronde", "plus-size build"), o("costaude", "Costaude", "stocky build")],
  hairCut: [
    o("court", "Court", "short"), o("carre", "Carré", "bob-cut"), o("mi-long", "Mi-long", "shoulder-length"), o("long", "Long", "long"),
    o("boucle", "Bouclé", "curly"), o("afro", "Afro", "natural afro"), o("tresses", "Tresses", "braided"), o("chignon", "Chignon", "loosely tied-up"), o("rase", "Rasé", "closely shaved"),
  ],
  hairColor: [o("noir", "Noir", "black"), o("brun", "Brun", "dark brown"), o("chatain", "Châtain", "chestnut"), o("blond", "Blond", "blonde"), o("roux", "Roux", "ginger"), o("gris", "Gris", "grey"), o("blanc", "Blanc", "white")],
  eyes: [o("marron", "Marron", "brown eyes"), o("noisette", "Noisette", "hazel eyes"), o("vert", "Vert", "green eyes"), o("bleu", "Bleu", "blue eyes"), o("gris", "Gris", "grey eyes")],
  outfit: [
    o("casual", "Décontracté", "a plain cotton t-shirt and jeans"), o("cosy", "Cocooning", "a soft knitted jumper"), o("business", "Professionnel", "a tailored blazer over a simple top"),
    o("sport", "Sportif", "unbranded sportswear"), o("chic", "Chic", "an elegant understated outfit"), o("street", "Streetwear", "an unbranded oversized hoodie"),
  ],
  accessories: [o("aucun", "Aucun", ""), o("lunettes", "Lunettes", "thin-framed glasses"), o("boucles", "Boucles d'oreilles", "small earrings"), o("montre", "Montre", "a simple wristwatch"), o("casquette", "Casquette", "a plain cap"), o("foulard", "Foulard", "a scarf")],
  makeup: [o("aucun", "Aucun", "no makeup"), o("naturel", "Naturel", "minimal natural makeup"), o("sophistique", "Sophistiqué", "polished makeup")],
  personality: [
    o("chaleureux", "Chaleureux", "warm and approachable"), o("energique", "Énergique", "lively and enthusiastic"), o("pose", "Posé", "calm and thoughtful"),
    o("drole", "Drôle", "playful and witty"), o("expert", "Expert", "knowledgeable and precise"), o("elegant", "Élégant", "graceful and composed"),
  ],
  expression: [o("sourire", "Sourire léger", "a slight natural smile"), o("franc", "Sourire franc", "an open genuine smile"), o("neutre", "Neutre", "a relaxed neutral expression"), o("curieux", "Curieux", "a curious, raised-brow expression")],
} as const;
export type CharacterField = keyof typeof CHARACTER;
export const MIN_AGE = 21;
export const MAX_AGE = 80;

export const promptOf = (list: readonly Option[], id: string) => list.find((x) => x.id === id)?.prompt ?? "";
export const labelOf = (list: readonly { id: string; label: string }[], id: string) => list.find((x) => x.id === id)?.label ?? id;

export const CAPTION_STYLES = [
  { id: "impact", label: "Impact", hint: "Mot actif coloré qui rebondit" },
  { id: "pilule", label: "Pilule", hint: "Mot actif sur fond plein" },
  { id: "sobre", label: "Sobre", hint: "Phrase fixe, ombre douce" },
  { id: "aucun", label: "Sans", hint: "Aucun sous-titre" },
] as const;

export const REPORT_CATEGORIES = [
  { id: "ressemblance", label: "Une personne réelle est imitée" },
  { id: "faux-temoignage", label: "Faux témoignage ou fausse recommandation" },
  { id: "marque", label: "Atteinte à une marque ou à un droit d'auteur" },
  { id: "tromperie", label: "Publicité trompeuse" },
  { id: "autre", label: "Autre" },
] as const;
