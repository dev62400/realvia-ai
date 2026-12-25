# Realvia AI

Plateforme SaaS qui transforme une fiche produit en publicité vidéo présentée par un personnage IA fictif : import du produit, personnage réutilisable, script, storyboard à valider, animation, montage, export MP4.

L'architecture, l'étude des moteurs IA, les coûts et les limites connues sont dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Lancer en local

Prérequis : Node 22, Docker, FFmpeg et la police Inter (`apt install ffmpeg fonts-inter`).

```bash
npm install
```

```bash
cp .env.example .env.local && npm run db:start
```

`db:start` affiche l'adresse et les clés Supabase à reporter dans `.env.local`. Lancez ensuite le site et le worker, dans deux terminaux :

```bash
npm run dev
```

```bash
npm run worker
```

Sans clé IA, mettez `REALVIA_SANDBOX=1` : tout le parcours fonctionne avec des images et des voix factices, marquées « BAC À SABLE ».

## Utiliser Realvia sans payer

- **Monter mes clips** (`/app/clips`) fonctionne sans aucune clé : vous importez vos vidéos, Realvia ajoute sous-titres, prix, logo et musique, puis exporte le MP4. Aucun crédit n'est débité.
- `GEMINI_TEXT_ONLY=1` avec une clé Google gratuite active les scripts, l'analyse du produit et la traduction. Les images, voix et vidéos payantes ne sont alors jamais appelées. Google peut utiliser les données envoyées avec l'offre gratuite pour améliorer ses produits : à éviter pour les données de vos clients.

## Clés à fournir

| Variable | Ce qu'elle débloque | Où l'obtenir |
|---|---|---|
| `GEMINI_API_KEY` | Analyse produit, scripts, personnages, voix, vidéo. **Suffit pour une première vraie vidéo.** | Google AI Studio, facturation activée |
| `FAL_KEY` | Mode « Voix verrouillée » (OmniHuman) et plans produit Kling | fal.ai, crédit prépayé |
| `ELEVENLABS_API_KEY` | Voix plus expressives, sous-titres calés au mot près | ElevenLabs, offre payante pour l'usage commercial |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Abonnements et packs de crédits | Stripe |

Les comptes dont l'e-mail figure dans `ADMIN_EMAILS` sont illimités : ni crédits, ni abonnement, ni filigrane, 4K incluse. Les moteurs IA, eux, facturent toujours leurs générations au titulaire des clés.

Les clés restent sur le serveur et le worker. Seules l'adresse et la clé publique Supabase arrivent dans le navigateur.

## Mettre en production

1. **Supabase** : créez un projet, appliquez `supabase/migrations`, activez la confirmation des e-mails et un service d'envoi (SMTP). La confirmation est indispensable : les adresses de `ADMIN_EMAILS` deviennent administratrices dès qu'elles sont confirmées. Ajoutez `https://votre-domaine/auth/confirm` aux adresses de redirection.
2. **Site et worker** : une seule image Docker. Le site utilise la commande par défaut, le worker `npm run worker`. Le worker a besoin d'environ 2 CPU et 2 Go de mémoire, davantage pour la 4K. Vous pouvez en lancer plusieurs.
3. **Stripe** : créez un webhook vers `https://votre-domaine/api/stripe/webhook` avec les événements `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` et `invoice.paid`. Activez Stripe Tax puis `STRIPE_TAX=1`, sinon la TVA n'est pas ajoutée aux prix HT.
4. Laissez `REALVIA_SANDBOX=0`.

Les clips importés vont jusqu'à 150 Mo : vérifiez la taille maximale d'envoi de votre offre Supabase, plus basse sur l'offre gratuite.

## Vérifier

```bash
npm run typecheck && npm test
```

Les tests `*.db.test.ts` utilisent la base locale. Arrêtez le worker avant de les lancer. `npm run pricing` affiche la marge de chaque offre.
