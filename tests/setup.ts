import { loadEnvFile } from "node:process";
try { loadEnvFile(".env.local"); } catch { /* seuls les tests de base de données en ont besoin */ }
// Les tests n'utilisent jamais de vraies clés : tout appel fournisseur est simulé.
Object.assign(process.env, { GEMINI_API_KEY: "test-google", FAL_KEY: "test-fal", ELEVENLABS_API_KEY: "test-eleven", STRIPE_SECRET_KEY: "sk_test_x", STRIPE_WEBHOOK_SECRET: "whsec_test", REALVIA_SANDBOX: "0", BROLL_ENGINE: "google" });
