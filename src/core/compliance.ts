/**
 * Garde-fous déterministes, appliqués même si le contrôle par IA est indisponible.
 * Un personnage fictif présente le produit au nom de la marque : il ne peut pas prétendre l'avoir acheté ou testé.
 */
export type Issue = { level: "block" | "warn"; message: string; excerpt: string };

const RULES: { level: Issue["level"]; message: string; re: RegExp }[] = [
  {
    level: "block",
    message: "Faux témoignage : Realvia refuse les récits personnels d'achat ou d'usage, car leur authenticité ne peut pas être vérifiée.",
    re: /\b(?:je l['’]ai|j['’]ai)\s+(?:enfin\s+|vraiment\s+|tout\s+)?(?:test[ée]e?s?|essay[ée]e?s?|utilis[ée]e?s?|achet[ée]e?s?|command[ée]e?s?|adopt[ée]e?s?|reçue?s?)|\bje l['’](?:utilise|adore|ai adopt)|\bdepuis que (?:je l['’]|j['’]ai)|(?:chang[ée]|transform[ée]) ma vie|\bmes? (?:cheveux|peau|visage|boutons|douleurs) (?:est|sont|a|ont)\b|\bma peau (?:est|a|n)|\ben tant que client/iu,
  },
  {
    level: "block",
    message: "Fake testimonial: an AI character cannot claim personal purchase or use.",
    re: /\bI(?:['’]ve| have)\s+(?:been using|tried|tested|bought|used|ordered)|\bI (?:tried|tested|bought|ordered|use) (?:it|this|these)\b|changed my life|\bmy skin (?:is|feels|has)|\bas a customer\b/iu,
  },
  {
    level: "block",
    message: "Recommandation attribuée à des tiers sans preuve (experts, stars, clients).",
    re: /\b(?:recommand[ée]e?s?|approuv[ée]e?s?|valid[ée]e?s?) par (?:les |des |mon |ma )?(?:m[ée]decins?|dermatologues?|dentistes?|experts?|stars?|c[ée]l[ée]brit[ée]s?|influenceu)|\b(?:doctor|dermatologist|celebrity)[- ](?:recommended|approved)/iu,
  },
  {
    level: "block",
    message: "Allégation de santé interdite dans une publicité générée.",
    re: /\b(?:gu[ée]ri[rt]?s?|soigne[rnt]*|heals?)\b/iu,
  },
  {
    level: "warn",
    message: "Superlatif ou promesse absolue : gardez-le uniquement si vous pouvez le prouver.",
    re: /\b(?:n[°o]\s?1|num[ée]ro un|le meilleur|la meilleure|100\s?%|garanti[es]*|miracle|r[ée]volutionnaire|cliniquement|scientifiquement prouv|best ever|guaranteed)(?!\p{L})/iu,
  },
];

export function checkText(text: string, bannedWords: string[] = []): Issue[] {
  const issues: Issue[] = [];
  for (const r of RULES) {
    const m = text.match(r.re);
    if (m) issues.push({ level: r.level, message: r.message, excerpt: m[0].trim() });
  }
  const low = text.toLowerCase();
  for (const w of bannedWords) {
    if (w.trim() && low.includes(w.trim().toLowerCase())) issues.push({ level: "block", message: "Mot interdit par votre identité de marque.", excerpt: w.trim() });
  }
  return issues;
}

/** Images réelles, voix de synthèse. */
export const VOICE_DISCLOSURE: Record<string, string> = {
  fr: "Voix générée par IA", en: "AI-generated voice", es: "Voz generada por IA", de: "KI-generierte Stimme",
  it: "Voce generata dall'IA", pt: "Voz gerada por IA", nl: "Door AI gegenereerde stem", pl: "Głos wygenerowany przez AI",
};
export const DISCLOSURE: Record<string, string> = {
  fr: "Vidéo générée par IA", en: "AI-generated video", es: "Vídeo generado por IA", de: "KI-generiertes Video",
  it: "Video generato dall'IA", pt: "Vídeo gerado por IA", nl: "Door AI gegenereerde video", pl: "Film wygenerowany przez AI",
};
