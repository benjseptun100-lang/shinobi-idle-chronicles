# Guide de déploiement — Shinobi Idle Chronicles

Ce guide couvre l'installation locale, les tests, puis la mise en ligne sur
Vercel, Netlify ou un VPS. Aucune étape ne nécessite de modification du code.

## 1. Installation locale

```bash
# Prérequis : Node.js 20+ (22 recommandé)
unzip shinobi-idle-chronicles.zip -d shinobi-idle-chronicles
cd shinobi-idle-chronicles
npm install
npm test          # vitest run : suites du moteur et de la couche RPG
npm run typecheck  # vérification TypeScript stricte
npm run dev        # http://localhost:5173 (SPA ; endpoints /api via `vercel dev`)
```

Les fonctions `api/*.ts` s'exécutent en local avec `npx vercel dev`, ou se
testent directement via `node --experimental-strip-types scripts/smoke-api.ts`
(requêtes web réelles sur les quatre handlers).

Premier démarrage : le jeu crée une sauvegarde locale automatiquement
(localStorage). Les gains hors-ligne sont plafonnés à 8 heures.

## 2. Build de production

```bash
npm run build     # SPA statique Vite (dist/)
npm run preview   # sert le build localement
```

Architecture : SPA côté client (Vite + React) et quatre fonctions
serverless Vercel dans `api/` (`checkout`, `webhook`, `guilds`,
`leaderboard`). Les URL `/api/*` restent inchangées.

PWA : le jeu est installable sur mobile (manifeste
`public/manifest.webmanifest`, service worker `public/sw.js`). Les icônes
sont générées par le code au prébuild (`scripts/generate-icons.mjs`,
aucune image versionnée) ; le service worker met en cache la page et les
ressources statiques pour un jeu hors-ligne, mais jamais l'API `/api/*`.
La couche est vérifiée par `scripts/verify-pwa.test.ts`.

Contraintes de déploiement Vercel vérifiées en production :

- Le `package.json` DOIT déclarer `"type": "module"` : sans ce champ, même
  une fonction sans import échoue avec `FUNCTION_INVOCATION_FAILED`
  (interopérabilité default export ESM/CJS). La configuration Vite vit
  dans `vite.config.mts` (toujours ESM, indépendamment du package).
- Les gestionnaires `api/*.ts` utilisent le style d'invocation classique
  `(req, res)` : le runtime zero-config de Vercel n'appelle PAS les
  gestionnaires avec un objet `Request` web.
- Les fonctions `api/*.ts` sont AUTONOMES : chaque fonction lambda
  n'embarque que son propre fichier transpilé et `node_modules` ; AUCUN
  import relatif (vers `src/` ou un voisin de `api/`) ne se résout au
  runtime (`ERR_MODULE_NOT_FOUND`). La logique partagée est donc
  dupliquée dans chaque fonction depuis `src/lib/` (commentaire
  « AUTONOME » en tête de fichier) ; `scripts/verify-api-parity.test.ts`
  rejoue les mêmes scénarios des deux côtés et bloque toute dérive.

## 3. Déploiement Vercel (recommandé)

Le projet est une SPA côté client (Vite + React) : le build produit des
fichiers statiques servis depuis `dist/`, et les fonctions `api/*.ts`
sont déployées comme fonctions serverless Vercel.

1. Poussez le projet sur GitHub (voir section 7 si le dépôt existe déjà).
2. Sur vercel.com : « Add New Project », importez le dépôt.
3. Framework : Vite (voir `vercel.json`). Les fonctions `api/*.ts` sont
   détectées automatiquement. Aucun réglage supplémentaire requis.
4. Variables d'environnement (Production et Preview) :
   - `STRIPE_SECRET_KEY` : clé secrète Stripe (cf. section 5).
5. Deploy. La commande `npm run build` est utilisée telle quelle.

## 4. Déploiement Netlify

1. Importez le dépôt sur app.netlify.com.
2. Build command : `npm run build`, publish : `dist`.
3. Variables d'environnement : idem Vercel.
4. Les fonctions du dossier `api/` suivent le format Vercel
   (handler classique `(req, res)`) : pour Netlify, placez-les dans
   `netlify/functions` en adaptant la signature au format Netlify.

## 5. Mise en production du paiement VIP

Le tunnel fonctionne en mode démo sans configuration : `/api/checkout` crée
une session locale. Pour Stripe :

1. Créez un compte sur stripe.com, récupérez la clé secrète (`sk_live_...`).
2. Définissez `STRIPE_SECRET_KEY` dans l'environnement du déploiement.
3. Dans `src/lib/checkout-core.ts`, remplacez le corps de `buildSession`
   (cas `demo: false`) par la création d'une session Stripe Checkout :
   mode `subscription`, prix 6,99 EUR/mois, `success_url` et `cancel_url`
   depuis la requête validée.
4. Configurez dans Stripe un webhook vers
   `https://votre-domaine/api/webhook`, événements :
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`.
5. Dans `api/webhook.ts`, vérifiez l'en-tête `Stripe-Signature`
   avant `validateWebhook`, puis persistez l'action retournée par
   `vipActionForEvent` (base PostgreSQL de progression).

Rappel réglementaire : affichez prix, périodicité et conditions d'annulation
avant l'abonnement, conformément à la réglementation européenne sur les
engagements automatiques reconduits.

## 6. Base de données PostgreSQL

Le projet est livré avec persistance locale (localStorage) et
synchronisation cloud prête (`syncCloud` dans `src/lib/game-save.ts`).
Pour activer la synchronisation :

1. Créez une base PostgreSQL (tables : `players`, `progression`,
   `guilds`, `market`).
2. Exposez un endpoint `GET/POST` aligné sur le format de `serialize` /
   `deserialize` : `{ state: <sauvegarde JSON>, savedAt: <ms epoch> }`.
3. Renseignez l'endpoint et le jeton du joueur via `SyncOptions`.

## 7. Réconciliation avec un dépôt GitHub existant

```bash
cd shinobi-idle-chronicles
git init
git add .
git commit -m "Shinobi Idle Chronicles : moteur, village, marché, mini-jeux, VIP"
git remote add origin https://github.com/<compte>/<depot>.git
git push -u origin main --force   # écrase la version distante si besoin
```

Pour merger plutôt qu'écraser, remplacez le push par :
`git pull origin main --allow-unrelated-histories` puis réglez les
conflits avant de pousser.

## 8. Contrôles avant mise en ligne

- `npm test` : suites Vitest toutes au vert ; `node --experimental-strip-types --test scripts/verify-local.test.ts` : 77 vérifications.
- `node --experimental-strip-types scripts/smoke-api.ts` : les quatre endpoints `/api/*` répondent (codes 200/400/405 attendus).
- `npm run typecheck` : aucune erreur.
- Testez le tunnel VIP en mode démo : abonnement, coffre mensuel
  (1 000 pièces de marché), annulation.
- Testez un cycle complet : invocation, quête PNJ, achat à l'échoppe,
  vente, mini-jeu, gain hors-ligne après fermeture de l'onglet.
