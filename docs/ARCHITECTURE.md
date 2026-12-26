# Architecture de Realvia AI

Relevés du 25 décembre 2026.

## Vue d'ensemble

```
Navigateur ──► Site Next.js ──► Postgres (Supabase) ◄── Worker(s) Node + FFmpeg
                  │                 file de jobs              │
                  ├──► Stripe                                 ├──► Google Gemini
                  └──► stockage privé ◄───────────────────────┤──► fal.ai
                                                              └──► ElevenLabs
```

- **Site** (`src/app`, `src/server`) : interface, authentification, règles métier. Il débite les crédits et met les jobs en file, sans jamais attendre une génération longue. Les textes courts (scripts, contrôle, traduction) sont appelés directement.
- **Worker** (`worker/`) : exécute les générations et le montage. On en ajoute pour absorber la charge.
- **Noyau** (`src/core`) : moteurs IA, prix, règles de conformité, montage. Partagé par les deux.

## De la fiche produit au MP4

1. **Produit** : lecture de la fiche Shopify publique, ou fichiers importés. Les photos sont réencodées, trois vues sont tirées de la vidéo, puis un modèle de vision décrit forme, couleurs, inscriptions et prise en main.
2. **Personnage** : un portrait, puis une planche de référence sous plusieurs angles. Visage, description et voix sont enregistrés.
3. **Script** : trois variantes, à partir des seuls arguments validés dans la fiche.
4. **Storyboard** : une image par scène, produite avec le portrait, la planche et les photos du produit en référence. C'est l'étape qui fixe la ressemblance. L'utilisateur valide avant de payer l'animation.
5. **Animation**, selon le mode :
   - *Voix verrouillée* : la voix du personnage est synthétisée, puis OmniHuman anime le visage dessus. Les plans produit passent par Google Omni ou Kling, avec voix off.
   - *Tout-en-un* : Google Omni produit image et voix ensemble. Une seule clé, moins cher, mais le timbre peut varier entre scènes.
6. **Montage** FFmpeg : coupes, sous-titres animés, prix, logo, musique qui baisse sous la voix, niveau sonore normalisé, mention IA. Refaire un montage est gratuit.

### Clips importés

Le moteur `clips`, ou une scène dont `source_path` est rempli, n'appelle aucun fournisseur et coûte 0 crédit. Le worker convertit le clip (orientation, HDR vers SDR, 30 images/s, métadonnées de position supprimées), efface l'original, cale les sous-titres saisis sur la parole détectée, puis lance le montage habituel. Les formats lisibles par ffmpeg sont limités à une liste, pour bloquer les listes de lecture déguisées en vidéo.

La mention IA n'est retirée que si l'utilisateur déclare des images réelles et que le fichier ne se déclare pas lui-même généré par IA. La déclaration de droits est horodatée dans `scenes.source_attested_at`. Seul le texte des sous-titres est contrôlé, pas le son du clip.

**Photos.** Une photo devient une scène animée (zoom lent, fond flou) dont la durée suit le texte ou la voix.

**Mode Images Nano Banana.** Le personnage et une image par scène viennent de Nano Banana (0,034 $ l'image en 1K, documentation Google), avec le portrait et le produit en référence. Le mouvement et la voix sont gratuits. Une vidéo de trois scènes coûte environ 0,12 $, contre 1,70 $ avec le moteur vidéo. Les lèvres ne bougent pas.

**Voix off libre.** Supertonic 3 tourne sur processeur via sherpa-onnx, sans appel externe : environ 0,4 s de calcul par seconde de voix sur un cœur, 400 Mo de mémoire. Sur Vercel, le modèle dépasse la place restante dans `/api/worker` : il est isolé dans `/api/voix`, réservé au serveur. Prix et nombres sont écrits en toutes lettres avant lecture (`src/core/spoken.ts`), les sous-titres gardent le texte d'origine. La vidéo porte alors la mention « Voix générée par IA ».

## Moteurs étudiés

Les pages de tarifs de plusieurs fournisseurs étaient inaccessibles pendant l'étude. Ces prix viennent surtout de sources secondaires et sont à confirmer sur votre première facture.

| Moteur | Rôle | Prix relevé | Décision |
|---|---|---|---|
| Google Omni 1.2 Flash | Vidéo + son, 3 à 15 s, jusqu'à 4K | [0,07 $/s en 720p, 0,104 $ en 1080p, 0,209 $ en 4K](https://www.eesel.ai/blog/gemini-omni-1-2-flash-pricing) | **Intégré**, moteur par défaut |
| Google Veo 3.1 | Vidéo + son | [0,40 $/s en 1080p, 0,60 $ en 4K](https://benchlm.ai/media-pricing/veo) | Écarté : plus cher qu'Omni |
| Google Nano Banana 2.1 | Images avec références | [0,034 $ en 1K, 0,050 $ en 2K](https://blog.laozhang.ai/en/posts/nano-banana-2-1) | **Intégré** |
| OmniHuman v2 (fal) | Visage animé par une voix | prix v2 non trouvé chez fal ; [v1 à 0,14 $/s](https://fal.ai/models/fal-ai/bytedance/omnihuman/llms.txt), retenu par prudence | **Intégré** |
| Kling 3.0 Pro (fal) | Plans produit | [0,112 $/s sans audio](https://fal.ai/learn/tools/how-to-use-kling-3-0-pro) | **Intégré**, option `BROLL_ENGINE=kling` |
| ElevenLabs v3 | Voix | [0,08 à 0,10 $ pour 1 000 caractères](https://elevenlabs.io/pricing/api) | **Intégré** |
| HeyGen Avatar IV | Avatar parlant | [environ 3 $/min](https://help.heygen.com/en/articles/10060327) | Non retenu : conditions de revente non trouvées |
| Runway Gen-4.5 | Vidéo | [12 crédits, soit 0,12 $/s](https://docs.dev.runwayml.com/guides/pricing/) | Non retenu : pas d'avantage de prix |
| FLUX.2 Pro | Images | [environ 0,03 $ par mégapixel](https://openrouter.ai/black-forest-labs/flux.2-pro) | Alternative possible |
| OpenAI Sora | Vidéo | [arrêt de l'API annoncé pour le 24/09/2026](https://zilliz.com/ai-faq/what-is-the-sora-shutdown-timeline) | Exclu |

**Droits commerciaux.** ElevenLabs réserve l'usage commercial aux offres payantes. fal indique un usage commercial pour Kling et FLUX. Faites relire les conditions de chaque fournisseur avant le lancement, en particulier la revente au sein d'un SaaS.

**Ajouter un moteur** : un fichier dans `src/core/providers` qui renvoie une image, une voix ou une tâche vidéo, une ligne dans `providers/index.ts`, un tarif dans `pricing.ts`. Les modèles se changent aussi par variable d'environnement (`GEMINI_VIDEO_MODEL`, `FAL_AVATAR_MODEL`…).

## Coûts et prix de vente

Un crédit couvre au plus 0,02 $ de coût API, avec 15 % de réserve pour les relances. Tous les prix découlent de cette règle, dans `src/core/pricing.ts`.

| Vidéo en 1080p | Voix verrouillée | Tout-en-un |
|---|---|---|
| 5 s | 0,74 $ · 44 crédits | 0,56 $ · 33 crédits |
| 15 s | 2,06 $ · 122 crédits | 1,68 $ · 99 crédits |
| 30 s | 3,93 $ · 234 crédits | 3,36 $ · 198 crédits |
| 60 s | 7,87 $ · 468 crédits | 6,72 $ · 396 crédits |

| Offre | Prix HT | Crédits | Coût API maximal | Marge après API et carte |
|---|---|---|---|---|
| Starter | 29 € | 450 | 8,10 € | 68 % |
| Pro | 79 € | 1 300 | 23,40 € | 67 % |
| Business | 199 € | 3 400 | 61,20 € | 66 % |
| Agence | 499 € | 9 000 | 162,00 € | 65 % |

Hypothèses : 1 $ = 0,90 €, crédits entièrement consommés, frais de carte de 2,9 % + 0,30 €. Hébergement, support et acquisition ne sont pas comptés. Un compte gratuit coûte au plus 1,08 €. L'administration compare chaque jour les coûts enregistrés aux ventes.

## Fiabilité

- Débit et mise en file se font dans une même transaction : jamais l'un sans l'autre, jamais de solde négatif.
- L'espace d'un administrateur n'est jamais débité. Ce droit se déduit du rôle à chaque appel. Les coûts API restent enregistrés.
- Un échec définitif rembourse l'étape, une seule fois.
- La référence d'une vidéo en cours est enregistrée avant l'attente. Après une coupure ou un redémarrage, le worker reprend la tâche déjà payée.
- Un worker arrêté brutalement libère ses jobs après deux minutes.
- Un événement Stripe rejoué ne crédite pas deux fois.

## Sécurité

- Clés API uniquement sur le serveur et le worker. Aucune n'est préfixée `NEXT_PUBLIC_`.
- Chaque table est protégée par RLS : un client lit son espace, n'écrit jamais directement. Coûts internes, jobs et signalements lui sont illisibles.
- Fichiers dans un espace privé, servis par des liens temporaires après contrôle de la session.
- L'import par lien refuse les adresses internes, y compris après redirection. Derrière un proxy sortant, c'est à lui de bloquer les réseaux privés.
- Suppression du compte : fichiers et données effacés.

**Clé serveur limitée.** Sans la clé maîtresse Supabase, le serveur s'identifie avec `REALVIA_SERVER_KEY`, dans l'en-tête `x-realvia-server`. Une fonction appelée avant chaque requête compare son empreinte et donne les droits du serveur sur `public` ; le stockage applique la même règle au seul bucket `media`. Elle ne donne accès ni à la gestion des comptes ni aux réglages du projet. Quiconque la détient peut lire et modifier toutes les données de Realvia : elle reste côté serveur, et se révoque en supprimant sa ligne dans `private.server_keys`.

## Conformité

- **Mention IA** incrustée dans chaque export et inscrite dans les métadonnées. L'obligation de signaler les hypertrucages s'applique [depuis le 2 août 2026](https://www.goodwinlaw.com/en/insights/publications/2026/08/alerts-technology-dpc-eu-ai-act-transparency-obligations-now-in-force). Le marquage lisible par machine demandé aux fournisseurs va plus loin que de simples métadonnées : voir ci-dessous.
- **Faux témoignages et fausses cautions** : bloqués par des règles fixes en français et en anglais, puis par une relecture IA quand la clé Google est présente. Dans les autres langues, seule la relecture IA les détecte.
- **Personnages** : fictifs, 21 ans minimum, sans import de visage.
- **Signalement** public et suspension d'un espace par l'administration.

## Ce que la V1 ne fait pas

| Sujet | État |
|---|---|
| Qualité et ressemblance réelles | À juger avec une vraie clé : les appels ont été testés contre des réponses simulées |
| Musique et effets sonores | L'utilisateur importe un morceau dont il a les droits. Pas de catalogue, pas d'effets sonores |
| 4K | Sur l'offre Business et au-delà, en mode Tout-en-un seulement |
| Formats 4:5 et 1:1 | Recadrés depuis le 9:16, faute de prise en charge par les moteurs |
| Signature C2PA | À ajouter : nécessite un certificat de signature |
| Personnes réelles | Refusées, tant qu'un parcours de consentement vérifié n'existe pas |
| Équipes | Le modèle de données les prévoit, les invitations ne sont pas faites |
| Anti-abus | Pas de captcha à l'inscription : à activer dans Supabase avant d'ouvrir les crédits gratuits |
| Textes juridiques | CGV, mentions légales et politique de confidentialité à faire rédiger par un juriste |
| Conservation | Les anciens rendus d'un projet restent stockés jusqu'à sa suppression |
