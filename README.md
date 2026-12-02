# Shinobi - Idle Chronicles

Jeu mobile web idle RPG : collectionnez des ninjas par invocations, développez
votre village, accomplissez les quêtes PNJ et progressez de rang Aspirant à Kage,
même hors-ligne (gains idle plafonnés à 8 heures).

## Stack technique

- **React 19** avec Vite (SPA côté client, montage `src/main.tsx` -> `src/App.tsx`)
- **Fonctions serverless Vercel** (`api/*.ts`) : endpoints `/api/*` en style classique `(req, res)`, autonomes (logique intégrée, aucun import relatif au runtime)
- **PWA** : manifeste `public/manifest.webmanifest`, service worker `public/sw.js` (jeu installable et jouable hors-ligne, API exclue du cache), icônes générées par le code (`scripts/generate-icons.mjs`)
- **Tailwind CSS v4** (`src/styles.css`)
- **Vitest** pour les tests
- **zod** pour la validation des sauvegardes

## Démarrage

```bash
npm install
npm run dev        # serveur de développement
npm test           # vitest run (tests du moteur et de la couche RPG)
npm run typecheck  # tsc --noEmit
```

> Note : ce bac à sable n'installe pas de paquets npm ; la vérification locale
> s'exécute avec `node --experimental-strip-types --test scripts/` :
> 77 vérifications du moteur (verify-local), 3 de la sauvegarde (verify-save),
> 2 du transfert (verify-transfer), 7 de parité API (verify-api-parity),
> 4 de la couche PWA (verify-pwa), plus `scripts/smoke-api.ts` (10 appels
> simulés des gestionnaires) et `scripts/check-declarations.mjs` (doublons
> lexicaux).

## Architecture

| Fichier | Rôle |
| --- | --- |
| `src/lib/game.ts` | Moteur pur : progression, invocations (pitié SSR à 60 tirages, SR garanti à 100 fragments, bannière à taux up avec vedette hebdomadaire, doublons convertis en fragments), dégâts, chakra, gains hors-ligne, migration des sauvegardes |
| `src/lib/rpg.ts` | Rangs de shinobi, statistiques (niveaux d'équipement, bonus de set et Sceaux de Vigueur inclus), bâtiments du village (objectifs par niveau), 14 quêtes PNJ déverrouillées par niveau et par prérequis (récompenses exp, ryō, fragments et équipement), 16 titres dont 6 titres narratifs débloqués par le journal de bord |
| `src/lib/combat.ts` | Combats de missions : affinités élémentaires (feu > vent > terre > foudre > eau), 10 missions d'histoire rang D à S (dont boss Kage des Ombres niv. 34) et 3 épreuves du Kage (niveaux 36 à 40, le sommet du jeu), six options de tour (attaque, jutsu, concentration, soin, esquive, assaut de groupe), récompenses doublées à la première victoire, résolution automatique déterministe avec rapport détaillé (`autoResolveCombat`) |
| `src/lib/ninja-progression.ts` | Progression des ninjas : grades (étoiles 1 à 5), évolution contre fragments et ryō, éveil (3 rangs au-delà du grade 5), niveaux (1 à 30, +2 % par niveau, exp des missions), talents (5 paliers en fragments : ATQ/PV/chakra/dégâts), rang d'affinité E à S nourri par les exploits, statistiques effectives avec détail des sources (`statBreakdown` : grade, éveil, niveau, affinité, talents), synergie du groupe actif |
| `src/lib/leaderboard.ts` | Classement global : score de puissance (niveau, collection, missions, trésorerie), fusion avec les rivaux, ligues, validation des DTO serveur |
| `src/lib/game-save.ts` | Sauvegarde versionnée (zod), localStorage, synchronisation cloud best-effort |
| `src/lib/save-transfer.ts` | Transfert de sauvegarde : code copiable `SIC1.<base64>.<somme de contrôle>` (FNV-1a), rejet des codes corrompus, blancs de copier-coller tolérés |
| `src/lib/save-file.ts` | Fichier de sauvegarde chiffré : export téléchargeable et import (onglet « Sauvegarde »), AES-GCM 256 bits, clé dérivée du mot de passe par PBKDF2 (SHA-256, 100 000 itérations), format `SICENC1.<sel>.<iv>.<chiffre>` |
| `src/components/career-stats.tsx` | Statistiques de carrière : rang, compteurs de quêtes, missions, collection et grades 5★, succès, codex, série de connexion, guilde, trésorerie, records des mini-jeux et historique des événements |
| `src/lib/mini-games.ts` | Règles de scoring pures des six mini-jeux (Réflexe, Sceau, Shuriken, Parade, Pont de corde, Énigme du Sage : 5 questions, banque de 8), bonus de difficulté par niveau, records |
| `src/lib/dailies.ts` | Quêtes quotidiennes rotatives : 3 quêtes/jour (tirage déterministe par date), progression = delta des compteurs depuis le snapshot de début de jour, réclamation unique par jour |
| `src/lib/achievements.ts` | Succès : 17 paliers évalués sur le contexte de jeu (niveau, collection, grades/éveils, missions, records, guilde, VIP, événements), débloqués puis réclamés une fois pour leurs récompenses |
| `src/lib/guild-quest.ts` | Quête de guilde hebdomadaire : rotation par semaine ISO, progression = delta de contribution depuis le snapshot, réclamation unique par semaine |
| `src/lib/guild-boss.ts` | Boss de guilde hebdomadaire : rotation par semaine ISO, dégâts = 100 + 25 × niveau par victoire de mission, récompense réclamable une fois quand PV = 0 |
| `src/lib/prestige.ts` | Éveil du Kage (prestige) : au niveau 40 avec l'épreuve III remportée, retour au niveau 1 contre des Sceaux du Kage (+2 % de statistiques et +5 % dexpérience par sceau, cumulables) ; ninjas, équipement, missions et succès conservés |
| `src/lib/streak.ts` | Série de connexion : jours consécutifs (clé de jour locale), remise à zéro après un trou, bonus réclamable une fois par jour sur un cycle de 7 jours (exp, ryō, fragments) |
| `src/lib/events.ts` | Événement hebdomadaire mondial : rotation déterministe par semaine ISO (8 événements), bonus globaux d'exp, ryō, fragments et taux de SSR appliqués aux gains hors-ligne, missions et invocations, plus un objectif hebdomadaire de victoires à récompense unique évolutive selon le rang, amplifié en fin de mois par la Convergence du Dernier Jour, et un calendrier lunaire des fenêtres à venir |
| `src/lib/codex.ts` | Codex de collection : 7 paliers évalués sur les ninjas possédés et leurs grades (4/8/12/16 ninjas, tous les SSR, 3 puis 5 ninjas 5★), réclamables une fois pour leurs récompenses |
| `src/lib/checkout-core.ts` | Noyau du tunnel VIP : validation des requêtes, sessions, webhooks, actions (pur et testable) |
| `src/lib/guilds.ts` | Guildes : adhésion, contributions, bonus de guilde (1 % par membre, plafonné à 10 %), classements |
| `src/lib/balance.ts` | Équilibrage : espérance de tirages SSR, économie du gacha, courbes d'exp et de coûts, rapport d'incohérences |
| `src/lib/guilds-server.ts` | Guildes en ligne : DTO serveur, réconciliation locale/serveur (max des contributions), vues agrégées |
| `src/lib/balance-config.ts` | Préréglages de gacha (standard, généreux, difficile) avec validation automatique des incohérences |
| `public/sw.js` + `public/manifest.webmanifest` | Couche PWA : navigation réseau d'abord avec repli hors-ligne, ressources statiques en cache versionné, `/api/*` jamais mis en cache |
| `scripts/generate-icons.mjs` | Icônes PWA générées par le code (encodeur PNG intégré, shuriken anticrénelé 4x4), exécuté aux scripts predev/prebuild |
| `src/assets/art.ts` + `art/` | Illustrations « L'Ombre contre le monde shinobi » (personnages originaux) : bannière, village, héros, écrans de victoire et de défaite, 16 portraits de ninjas et 10 antagonistes de missions, en WebP ; `scripts/build-art.mjs` les décode vers `public/art/` avant `dev` et `build` |
| `src/lib/sfx.ts` | Effets sonores Web Audio générés (aucun fichier audio) : carillon de réclamation (arpège do-mi-sol), fanfare de succès, bascule son/silence persistée dans localStorage |
| `src/lib/fragment-exchange.ts` | Boutique d'échange de fragments : trois offres (bourse de ryō au cours indexé niveau et sceaux du Kage, coffre d'équipement au hasard, Ferveur du dojo doublant l'expérience des missions pendant 2 heures, empilable) |
| `src/lib/chronicle.ts` | Journal de bord de campagne : chronique automatique des exploits (victoires, éveils du Kage, événements, convergences), plafonnée aux 30 dernières entrées, normalisée au chargement |
| `src/lib/story-chapters.ts` | Quêtes de scénario à chapitres : cinq chapitres de trois quêtes strictement séquentielles (objectifs mesurés sur les compteurs de jeu depuis le démarrage), verrouillées par niveau, bonus de fragments à chaque chapitre terminé, état des boss vaincus |
| `src/lib/story-bosses.ts` | Boss de fin de chapitre : cinq gardiens jouables (un par chapitre, débloqué à la complétion de celui-ci, vaincu une seule fois), calibrés sur la courbe des missions, adaptation au format mission de l'arène |
| `src/lib/seal-craft.ts` | Artisanat de sceaux (prestige secondaire) : après un premier Éveil du Kage, quatre voies de dix sceaux mineurs permanents (statistiques, expérience, fragments de missions, ryō) au coût croissant en ryō et fragments |
| `src/lib/ambient.ts` | Musique d'ambiance générative par zone (village, missions, épreuves du Kage) : boucles Web Audio (gamme, motif, basse, filtre), coupée par la même bascule que les effets, démarrée après le premier geste utilisateur |
| `src/lib/notifications.ts` | Rappels locaux des événements (Notification API, opt-in via la cloche de l'en-tête) : changement d'événement hebdomadaire, approche 24 h à l'avance et ouverture de la Convergence du Dernier Jour, calcul pur et testable |
| `src/lib/theme.ts` | Thème clair/sombre : préférence persistée (auto, clair, sombre), respect de la préférence système en mode auto, application par classe `light` remappant la palette via styles.css |
| `src/assets/event-art.ts` | Fonds d'écran d'événement : SVG 800×300 généré par couleur d'accent et icône (dégradé, halo, courbes), servi en data URI pour les panneaux de l'événement courant |
| `api/guilds.ts` | Fonction Vercel /api/guilds : classement, état, adhésion, contribution, départ (mode démo sans base, PostgreSQL via `DATABASE_URL`) ; autonome, logique dupliquée depuis `src/lib/guilds.ts` (garde `scripts/verify-api-parity.test.ts`) |
| `api/leaderboard.ts` | Fonction Vercel /api/leaderboard : classement global des rivaux, fusion avec le joueur courant (mode démo sans base, table `leaderboard_entries`) ; autonome, logique dupliquée depuis `src/lib/leaderboard.ts` |
| `db/schema.sql` | Schéma PostgreSQL : progression (`players`, `player_ninjas` avec grades, éveils, niveaux/exp, talents et affinités), guildes (`guilds`, `guild_members`), marché (`market_items`, `player_inventory`, `market_trades`), VIP (`vip_subscriptions`), missions (`player_missions`), classement (`leaderboard_entries`) |
| `api/checkout.ts` | Fonction Vercel POST /api/checkout : création de session (mode démo sans clé, Stripe en production via `STRIPE_SECRET_KEY`) ; autonome, logique dupliquée depuis `src/lib/checkout-core.ts` |
| `api/webhook.ts` | Fonction Vercel POST /api/webhook : confirmation d'abonnement (activation, renouvellement, annulation) ; autonome, logique dupliquée depuis `src/lib/checkout-core.ts` |
| `src/lib/market.ts` | Marché / Échoppe : achat (auto-équipement), vente à 50 %, démantèlement en fragments d'invocation (base selon la rareté, +2 par niveau), amélioration des articles (5 niveaux, +10 % de bonus par niveau), gestion des quatre emplacements |
| `src/components/combat-arena.tsx` | Arène de combat : sélection de missions, boss de chapitres (combat jouable, une seule victoire par gardien), six options de tour, barres de vie et de chakra, journal animé, écrans de victoire et de défaite illustrés, mode vitesse (résolution automatique avec rapport détaillé), panneau de l'Éveil du Kage, atelier de sceaux (prestige secondaire) |
| `src/components/leaderboard-panel.tsx` | Classement global : score de puissance détaillé, ligue, rang mondial, personnalisation (avatar, couleur, titre) |
| `src/components/ninja-portrait.tsx` | Portrait SVG de ninja par élément, cadré sans déformation, anneau de rareté |
| `src/components/market.tsx` | Interface de l'échoppe : stock, inventaire, équipement, amélioration, vente, démantèlement en fragments et boutique d'échange de fragments (bourse, coffre, Ferveur du dojo) |
| `src/lib/payments.ts` | Abonnement VIP à 6,99 €/mois : coffre mensuel (1 000 pièces de marché), Miroir des Anciens, badge VIP, tunnel d'achat délégué au backend |
| `src/hooks/use-game-progress.ts` | État global de jeu : gains idle au montage, tick 1 s (évaluation des succès, bascule jour/semaine), autosave 10 s, actions (invocations simples/x10 et bannière, missions, quêtes PNJ/quotidiennes/guilde, succès, bâtiments, groupe actif, évolution/éveil, amélioration d'équipement, profil, export/import de sauvegarde, éveil du Kage, réinitialisation) |
| `src/components/rpg-world.tsx` | Carte interactive du village (illustration SVG cadrée 4:3, sans déformation), chronique du village (scénario à chapitres), objectifs de bâtiments, événement hebdomadaire (panneau teinté à la couleur de l'événement), série de connexion, quêtes du jour et journal de quêtes |
| `src/components/events-panel.tsx` | Onglet Événements : événement courant avec objectif réclamable (fond SVG généré à la couleur de l'événement), calendrier lunaire des semaines ISO et fenêtres de Convergence, historique des événements vécus, statistiques (objectifs par semaine, taux de participation, meilleur événement) et succès associés |
| `src/components/ninja-hub.tsx` | Profil, journal de bord de campagne (chronique des exploits), invocations (dont bannière), mini-jeux, talents des ninjas, détail des statistiques par source, guildes (quête et boss hebdomadaires), succès et codex de collection |
| `src/components/mini-games.tsx` | Six mini-jeux animés : Réflexe, Sceau du parchemin, Lancer de shuriken, Parade du sabre, Pont de corde, Énigme du Sage (quiz) |

## Roadmap

1. [x] Carte interactive du village : objectifs de bâtiments et quêtes PNJ déverrouillées par niveau ; cadrage de l'illustration corrigé (viewBox 4:3, aucune déformation).
2. [x] Rangs, équipement et gains hors-ligne : rangs, idle et équipement livrés ; coffre VIP branché au hook.
6. [x] Combats de missions : affinités élémentaires, 10 missions d'histoire rang D à S (niveaux 1 à 34, dont le boss Kage des Ombres) puis 3 épreuves du Kage (36 à 40), actions tour par tour, récompenses doublées à la première victoire, fragments d'invocation en butin.
7. [x] Profondeur de jeu : six options de combat (soin, esquive, assaut de groupe), groupe actif avec meneur et synergie, grades, évolution et éveil des ninjas (jusqu'à 3 éveils au-delà de 5★, bonus d'affinité à chaque évolution/éveil, bandeau animé), niveaux de ninja (exp des missions, +2 % par niveau), bannière d'invocation à taux up (vedette hebdomadaire, doublons = fragments), inventaire à quatre emplacements avec amélioration (5 niveaux) et bonus de set, rang d'affinité E à S, personnalisation (avatar, couleur, titres), classement global avec ligues.
3. [x] Mini-jeux : six jeux avec records sauvegardés et animations (fade-in, pop, shake) : Réflexe, Sceau du parchemin, Lancer de shuriken, Parade du sabre, Pont de corde, Énigme du Sage ; respect de `prefers-reduced-motion`.
4. [x] Marché / Échoppe : achat/vente sur quatre emplacements (arme, artefact, tenue, talisman).
5. [x] Tunnel d'abonnement VIP : bouton d'abonnement branché à `/api/checkout` (mode démo sans clé), webhook `/api/webhook`, coffre mensuel, activation et annulation.
8. [x] Transfert de sauvegarde : onglet « Sauvegarde » (code copiable `SIC1.…`, import avec rejet des codes corrompus, réinitialisation confirmée).
9. [x] PWA : manifeste, icônes générées par le code, service worker (jeu installable et jouable hors-ligne, API exclue du cache).

## Contenu de jeu

- 16 ninjas (7 SSR : Kaen, Raiden, Suzume, Yuki, Akuma, Ryūji, Kaguya ; 9 SR), chacun illustré par un portrait SVG élémentaire, gradable de 1 à 5 étoiles (jusqu'à +60 % de statistiques), éveillable jusqu'à 3 fois au-delà du grade 5 (+10 % de statistiques par éveil, ◆) et lié au joueur par un rang d'affinité E à S (+2 % de dégâts par palier). Chaque évolution ou éveil renforce l'affinité de +25 points.
- Invocation simple (500 ryō) et invocation x10 (4 500 ryō, -10 %) garantissant au moins un ninja SR ; bannière à taux up (6 % de SSR, vedette hebdomadaire garantie à la pitié 60) ; doublon = fragments (SR +25, SSR +50).
- Chaque ninja progresse en niveau (1 à 30) grâce à l’exp des missions (+2 % de statistiques par niveau).
- Groupe actif de trois ninjas : le meneur prête son élément et son jutsu, les partenaires déclenchent l'assaut de groupe, et les éléments distincts offrent une synergie d'attaque.
- Six options de combat : attaque, jutsu, concentration (chakra et garde), sutra de soin (2 par combat), esquive (60 %), assaut de groupe (1 par combat).
- Équilibrage des missions : les statistiques de référence d'une mission sont celles de son niveau de déblocage, puis suivent le niveau du joueur par une courbe linéaire augmentée d'un terme quadratique saturé au rang Kage (`missionScale` dans `src/lib/combat.ts`) ; une vieille mission garde ainsi sa résistance au fil des niveaux, le rang A reste un mur et le rang S exige équipement et préparation (victoire chèrement acquise, défaite sans équipement). Le banc `scripts/calibrate-missions.mjs` mesure chaque mission contre des profils types, et `scripts/verify-balance.test.ts` verrouille la courbe.
- Épreuves du Kage : trois missions de fin de partie (niveaux 36, 38 et 40) au-delà du boss final, plus mordantes que lui et mieux récompensées (jusqu'à 115 fragments par victoire) ; chacune oppose un écho élémentaire (feu, eau, vent) qui récompense l'adaptation du meneur, et la troisième ne tombe qu'au prix d'un combat exténuant.
- Éveil du Kage (prestige) : au sommet (niveau 40 et épreuve III remportée), s'éveiller ramène au niveau 1 en conservant ninjas, équipement, missions accomplies et succès, contre des Sceaux du Kage permanents : +2 % de statistiques et +5 % d'expérience par sceau, un sceau de base plus un par épreuve du Kage remportée (jusqu'à 4 par éveil). Les sceaux voyagent avec les codes de transfert.
- Inventaire à quatre emplacements (arme, artefact, tenue, talisman) et 14 articles : amélioration payante jusqu'au niveau 5 (+10 % de bonus par niveau), 4 bonus de set (2 pièces équipées) et démantèlement des articles non équipés en fragments d'invocation (5/15/40 selon la rareté, +2 par niveau) pour financer évolutions, éveils et talents.
- Personnalisation : avatar, couleur d'accent et 16 titres déverrouillés par niveau, par exploit (guilde rejointe, palier codex, succès 5★) ou par le journal de bord : six titres narratifs (Première Encre, Lame du Village, Éveil du Sage, Enfant de la Lune, Chroniqueur du Village, Légende Vivante) scellés par les entrées de la chronique, dont les quatre types d'exploits pour la Légende Vivante.
- Boutique d'échange de fragments (Échoppe) : trois offres pour convertir les fragments d'invocation — bourse de ryō au cours du jour (indexé sur le niveau et les sceaux du Kage, +5 % par sceau), coffre d'équipement tirant au hasard un article d'échoppe non possédé (auto-équipé si l'emplacement est libre), et Ferveur du dojo doublant l'expérience des missions pendant 2 heures (empilable sur un booster actif).
- Journal de bord de campagne (Hub Ninja) : chronique automatique des exploits — premières victoires de missions, éveils du Kage, objectifs d'événements réclamés (Convergence comprise) — plafonnée aux 30 dernières entrées, persistée dans la sauvegarde et voyageant avec les codes de transfert.
- Quêtes de scénario à chapitres (onglet Village) : cinq chapitres narratifs de trois quêtes, strictement séquentiels et déverrouillés par niveau (1 à 32), dont les objectifs se mesurent sur les compteurs de jeu depuis le démarrage de la quête ; chaque chapitre terminé verse un bonus de fragments (15 à 120). Chaque chapitre garde son boss (onglet Missions) : un combat jouable, tour par tour ou en mode vitesse, ouvert à la complétion du chapitre, qui ne tombe qu'une fois et inscrit sa victoire dans le journal de bord (récompenses uniques de 300 exp à 4 200 exp, 20 à 120 fragments).
- Artisanat de sceaux (onglet Missions, après l'Éveil du Kage) : quatre voies de dix sceaux mineurs permanents — Vigueur (+1 % de statistiques), Sagacité (+1 % d'expérience), Ferveur (+1 % de fragments de missions), Fortune (+1 % de ryō de repos et de missions) — gravés contre ryō et fragments à coût croissant ; l'atelier s'ouvre après un premier Éveil du Kage.
- Classement global : score de puissance détaillé, cinq ligues, rang mondial fusionné avec les rivaux.
- 14 quêtes PNJ, du niveau 1 au niveau 30, avec chaînages de prérequis et récompenses d'équipement, de ryō, d'exp et de fragments (q11 à q14).
- 3 quêtes quotidiennes rotatives (tirage déterministe par date) sur les compteurs exp/victoires/invocations/mini-jeux : récompenses exp, ryō et fragments, réclamables une fois par jour.
- Chaque ninja a 5 talents achetables en fragments (Voie du fer, Peau de pierre, Chakra profond, Jutsu affûté, Voie du Kage).
- Boss de guilde hebdomadaire (rotation ISO) : les victoires de missions des membres infligent des dégâts ; récompense de guilde à PV = 0.
- 10 missions de combat rang D à S, du niveau 1 au niveau 34, ennemis mis à l'échelle du joueur, butin en exp, ryō et fragments (première victoire doublée).
- Entraînement au dojo : séances payantes en ryō (200 ryō/séance) offrant +75 exp de ninja à chaque membre du groupe actif (boutons ×1/×5 dans le Hub).
- Série de connexion : 🔥 bonus quotidien réclamable une fois par jour, sur un cycle de 7 jours (jusqu'à 1 000 exp, 1 500 ryō et 50 fragments le jour 7) ; la série repart à 1 après un jour manqué.
- Événement hebdomadaire mondial (rotation par semaine ISO, 8 événements : Brasier, Fortune, Tempêtes, Festival du Village, Givre, Aube, Ombre, Dragon) : bonus globaux d'exp, de ryō, de fragments et de taux de SSR, appliqués aux gains hors-ligne, aux récompenses de missions et aux invocations. Chaque événement propose un objectif hebdomadaire (victoires de missions depuis le début de la semaine) dont la récompense, indexée sur le rang du joueur (+15 % par rang, jusqu'à +75 % au rang Kage), se réclame une fois par semaine. Les trois derniers jours de chaque mois, la Convergence du Dernier Jour amplifie l'événement courant : +30 % d'exp, de ryō et de fragments, +2 % de taux de SSR ; son arrivée est annoncée sept jours à l'avance dans le panneau de l'événement, et trois succès supplémentaires récompensent les objectifs réclamés (premier objectif, régularité, réclamation pendant une Convergence). Un calendrier lunaire dans le panneau liste les semaines ISO à venir et les prochaines fenêtres de Convergence, une bannière annonce l'ouverture d'une Convergence pendant la session, et les statistiques de carrière affichent l'historique des événements (objectifs réclamés par événement). Un succès de collection couronne le joueur ayant réclamé un objectif pour chacun des huit événements. Un onglet Événements regroupe l'événement courant, le calendrier, l'historique et les succès associés, et chaque événement teinte son panneau de sa propre couleur d'accent, soulignée d'un fond SVG généré à la couleur de l'événement (la Convergence impose la sienne pendant sa fenêtre). Chaque réclamation (objectif d'événement, bonus de série, quête et boss de guilde, codex, succès) déclenche un carillon Web Audio, et une fanfare accompagne les succès. Une musique d'ambiance générative accompagne le jeu par zone (village paisible, missions tendues, épreuves du Kage épiques), démarrée après le premier geste utilisateur ; un bouton dans l'en-tête active ou coupe la musique et les effets (préférence conservée). Une cloche dans l'en-tête active les rappels locaux : le navigateur avertit du changement d'événement hebdomadaire, de l'approche de la Convergence 24 heures à l'avance et de son ouverture. L'onglet Événements affiche des statistiques : objectifs réclamés par semaine ISO (graphique en barres sur les huit dernières semaines), taux de participation depuis la première réclamation et meilleur événement. Un bouton de thème dans l'en-tête bascule entre mode automatique (préférence du système), clair et sombre ; la palette claire remappe l'ensemble des panneaux.
- Codex de collection (📖 dans le Hub) : 7 paliers réclamables (nombre de ninjas, tous les SSR, ninjas au grade 5★) offrant exp, ryō et fragments.
- 11 équipements achetables à l'échoppe sur quatre emplacements, plus 3 récompenses de quêtes et le Miroir des Anciens (VIP).
- 6 bâtiments (dont le Sanctuaire, niv. 14 : +15 % de fragments de mission par niveau), 6 rangs, 6 mini-jeux avec records, 3 guildes avec classement et quête hebdomadaire, 17 succès réclamables, 8 rivaux au classement mondial.
- Sauvegarde et transfert : progression conservée dans le navigateur, code de transfert exportable/importable (onglet « Sauvegarde »), fichier de sauvegarde chiffré téléchargeable et restaurable par mot de passe (AES-GCM), statistiques de carrière complètes, jeu installable sur l'écran d'accueil et jouable hors-ligne (PWA).
