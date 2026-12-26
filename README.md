# Realvia AI

Plateforme SaaS qui transforme une fiche produit en publicité vidéo présentée par un personnage IA fictif : import du produit, personnage réutilisable, script, storyboard à valider, animation, montage, export MP4.

L'architecture, l'étude des moteurs IA, les coûts et les limites connues sont dans [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Essayer sans rien installer ni payer

[Ouvrir Realvia dans GitHub Codespaces](https://codespaces.new/dev62400/realvia-ai?quickstart=1)

GitHub prépare une machine avec le site, le worker et la base de données, puis ouvre Realvia dans un nouvel onglet. Aucune clé n'est demandée et le compte que vous créez est administrateur. Prévoyez plusieurs minutes la première fois. L'adresse n'est accessible qu'à votre compte GitHub.

- Compte GitHub gratuit : 120 heures-cœur par mois, soit environ 60 heures sur cette machine à 2 cœurs.
- Arrêtez la machine quand vous avez fini, depuis <https://github.com/codespaces>. Vos vidéos y restent jusqu'à sa suppression. GitHub supprime une machine inutilisée après un délai, 30 jours par défaut : téléchargez vos MP4.
- Sur votre propre ordinateur, avec Docker, Node 22, FFmpeg et la police Inter : `npm install && npm run perso`.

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
- **Voix off gratuite** : dix voix libres, dans les huit langues de Realvia, calculées par votre propre serveur. `node scripts/voices.mjs` les installe (130 Mo ; fait tout seul sur Vercel, dans Docker et avec `npm run perso`). Modèle Supertonic 3, © 2026 Supertone Inc., licence OpenRAIL-M : usage commercial permis, avec des restrictions d'usage à relire dans la licence.
- `GEMINI_TEXT_ONLY=1` avec une clé Google gratuite active les scripts, l'analyse du produit et la traduction. Les images, voix et vidéos payantes ne sont alors jamais appelées. Google peut utiliser les données envoyées avec l'offre gratuite pour améliorer ses produits : à éviter pour les données de vos clients.

## Clés à fournir

| Variable | Ce qu'elle débloque | Où l'obtenir |
|---|---|---|
| `GEMINI_API_KEY` | Analyse produit, scripts, personnages, voix, vidéo. **Suffit pour une première vraie vidéo.** | Google AI Studio, facturation activée |
| `AI_VIDEO=0` (réglage) | Limite Google à Nano Banana et aux textes : une image par scène (environ 0,04 $), voix gratuite et mouvement calculé par Realvia. Les moteurs vidéo, bien plus chers, ne sont plus proposés. | — |
| `FAL_KEY` | Mode « Voix verrouillée » (OmniHuman) et plans produit Kling | fal.ai, crédit prépayé |
| `ELEVENLABS_API_KEY` | Voix plus expressives, sous-titres calés au mot près | ElevenLabs, offre payante pour l'usage commercial |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Abonnements et packs de crédits | Stripe |

Les comptes dont l'e-mail figure dans `ADMIN_EMAILS` sont illimités : ni crédits, ni abonnement, ni filigrane, 4K incluse. Les moteurs IA, eux, facturent toujours leurs générations au titulaire des clés.

Les clés restent sur le serveur et le worker. Seules l'adresse et la clé publique Supabase arrivent dans le navigateur.

## Mettre en ligne sur Vercel, sans serveur permanent

`vercel.json` suffit : le site est servi par Vercel, et chaque montage est lancé à la demande par `/api/worker` (5 minutes au plus). Une seule valeur secrète est nécessaire : `SUPABASE_SECRET_KEY`, ou `REALVIA_SERVER_KEY`, une clé limitée aux données de Realvia (son empreinte SHA-256 va dans `private.server_keys`). Avec `SIGNUPS_CLOSED=1`, un compte ne se crée que par `/inscription?invitation=CODE`, à usage unique (empreinte dans `private.invites`). L'adresse et la clé publique de la base sont dans `.env.production`.

- Réglages par défaut sur Vercel : 1080p et 50 Mo par clip, la limite de l'offre gratuite de Supabase.
- Dans Supabase, **Authentication > URL Configuration**, mettez l'adresse du site en *Site URL* et ajoutez-la, suivie de `/**`, aux adresses de redirection.
- L'offre gratuite (Hobby) est réservée à un usage personnel, non commercial. Passez à une offre payante avant de vendre l'accès au site.

## Mettre en ligne sur un petit serveur (Render ou équivalent)

Un projet Supabase gratuit et un service Render gratuit suffisent pour monter ses clips. Site et worker tournent dans le même conteneur (`npm run solo`), décrit par `render.yaml`.

1. Supabase : créez un projet et appliquez `supabase/migrations`. Si ce n'est pas celui de `render.yaml`, remplacez-y l'adresse et la clé publique.
2. Ouvrez <https://render.com/deploy?repo=https://github.com/dev62400/realvia-ai> et remplissez `SUPABASE_SECRET_KEY` et `ADMIN_EMAILS`.
3. Dans Supabase, **Authentication > URL Configuration**, mettez l'adresse Render en *Site URL* et ajoutez `https://votre-adresse.onrender.com/**` aux adresses de redirection.
4. Inscrivez-vous avec l'adresse de `ADMIN_EMAILS` et confirmez l'e-mail reçu.

Limites de ces offres : 720p, 50 Mo par clip, 1 Go de fichiers, montage lent (environ 4 minutes pour 11 secondes de vidéo, mesuré avec un dixième de processeur), site endormi après 15 minutes sans visite, projet Supabase mis en pause après une semaine d'inactivité. Sans service d'envoi d'e-mails (SMTP), Supabase n'écrit qu'aux membres de votre équipe : personne d'autre ne peut confirmer un compte. Pour des clients, suivez la section suivante.

## Mettre en production

1. **Supabase** : créez un projet, appliquez `supabase/migrations`, activez la confirmation des e-mails et un service d'envoi (SMTP). La confirmation est indispensable : les adresses de `ADMIN_EMAILS` deviennent administratrices dès qu'elles sont confirmées. Ajoutez `https://votre-domaine/auth/confirm` aux adresses de redirection.
2. **Site et worker** : une seule image Docker. Le site se lance avec `npm run start`, le worker avec `npm run worker:prod`. La commande par défaut lance les deux ensemble. Le worker a besoin d'environ 2 CPU et 2 Go de mémoire, davantage pour la 4K. Vous pouvez en lancer plusieurs.
3. **Stripe** : créez un webhook vers `https://votre-domaine/api/stripe/webhook` avec les événements `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted` et `invoice.paid`. Activez Stripe Tax puis `STRIPE_TAX=1`, sinon la TVA n'est pas ajoutée aux prix HT.
4. Laissez `REALVIA_SANDBOX=0`.

Les clips importés vont jusqu'à 150 Mo : vérifiez la taille maximale d'envoi de votre offre Supabase, plus basse sur l'offre gratuite.

## Vérifier

```bash
npm run typecheck && npm test
```

Les tests `*.db.test.ts` utilisent la base locale. Arrêtez le worker avant de les lancer. `npm run pricing` affiche la marge de chaque offre.
