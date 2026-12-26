// Lu uniquement côté serveur et worker. Aucune de ces variables n'est préfixée NEXT_PUBLIC_ : elles ne quittent jamais le serveur.
const v = (k: string) => process.env[k]?.trim() || undefined;

export const env = {
  get supabaseUrl() { return must("NEXT_PUBLIC_SUPABASE_URL"); },
  get supabasePublishable() { return must("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"); },
  get supabaseSecret() { return v("SUPABASE_SECRET_KEY"); },
  /** Clé limitée aux données de Realvia, utilisée quand la clé maîtresse n'est pas fournie (migration cle_serveur). */
  get serverKey() { return this.supabaseSecret ? undefined : must("REALVIA_SERVER_KEY", "SUPABASE_SECRET_KEY ou REALVIA_SERVER_KEY"); },
  /** 1 : compte possible seulement avec une invitation. */
  get signupsClosed() { return v("SIGNUPS_CLOSED") === "1"; },
  get appUrl() { return v("APP_URL") ?? v("RENDER_EXTERNAL_URL") ?? (v("VERCEL_PROJECT_PRODUCTION_URL") && `https://${v("VERCEL_PROJECT_PRODUCTION_URL")}`) ?? "http://localhost:3000"; },
  get vercel() { return !!v("VERCEL"); },
  /** Aucun worker permanent : les jobs sont lancés à la demande par `/api/worker`. */
  get onDemand() { return this.vercel || v("REALVIA_ON_DEMAND") === "1"; },
  get google() { return v("GEMINI_API_KEY"); },
  /** Clé Google gratuite : textes seulement. Images, voix et vidéos, payantes, ne sont jamais appelées. */
  get googleMedia() { return v("GEMINI_TEXT_ONLY") === "1" ? undefined : v("GEMINI_API_KEY"); },
  /** 0 = Nano Banana et textes seulement : aucun moteur vidéo, bien plus cher, n'est proposé. */
  get aiVideo() { return v("AI_VIDEO") !== "0"; },
  get fal() { return v("FAL_KEY"); },
  get elevenlabs() { return v("ELEVENLABS_API_KEY"); },
  get stripe() { return v("STRIPE_SECRET_KEY"); },
  get stripeWebhook() { return v("STRIPE_WEBHOOK_SECRET"); },
  /** Calcul de TVA par Stripe Tax, à activer dans Stripe avant de mettre 1. */
  get stripeTax() { return v("STRIPE_TAX") === "1"; },
  /** Mode bac à sable : images et clips factices, marqués comme tels. Jamais en production. */
  get sandbox() { return v("REALVIA_SANDBOX") === "1"; },
  /**
   * Mode personnel (`npm run perso`) : tout tourne sur une seule machine, pour une seule personne. Tout compte est administrateur,
   * et les fichiers passent par le site. Sans effet si la base n'est pas locale, pour ne jamais s'activer sur un vrai site.
   */
  get personal() { return v("REALVIA_PERSO") === "1" && new URL(this.supabaseUrl).hostname === "127.0.0.1"; },
  get adminEmails() { return (v("ADMIN_EMAILS") ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean); },
  /** Taille maximale d'un clip importé. 50 Mo au plus avec l'offre gratuite de Supabase. */
  get maxClipMb() { return Math.min(150, Number(v("MAX_CLIP_MB")) || (this.vercel ? 50 : 150)); },
  /** Plafond de résolution du serveur : 720p, 1080p ou vide. */
  get maxResolution() { const r = v("MAX_RESOLUTION"); return r === "720p" || r === "1080p" ? r : this.vercel ? "1080p" : null; },
  models: {
    get text() { return v("GEMINI_TEXT_MODEL") ?? "gemini-3.8-flash"; },
    get image() { return v("GEMINI_IMAGE_MODEL") ?? "gemini-nano-banana-2.1"; },
    get tts() { return v("GEMINI_TTS_MODEL") ?? "gemini-3.8-flash-tts"; },
    get video() { return v("GEMINI_VIDEO_MODEL") ?? "gemini-omni-1.2-flash"; },
    get eleven() { return v("ELEVENLABS_MODEL") ?? "eleven_v3"; },
    get avatar() { return v("FAL_AVATAR_MODEL") ?? "bytedance/omnihuman/v2"; },
    get kling() { return v("FAL_KLING_MODEL") ?? "fal-ai/kling-video/v3/pro/image-to-video"; },
  },
  /** Moteur des plans produit : google (défaut) ou kling. */
  get broll() { return v("BROLL_ENGINE") === "kling" ? "kling" : "google"; },
};

function must(k: string, label = k): string {
  const x = v(k);
  if (!x) throw new Error(`Variable d'environnement manquante : ${label}`);
  return x;
}
