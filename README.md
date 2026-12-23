# Dams Calendar — V0.1
Socle technique neuf, privé par conception. Aucune donnée personnelle, aucune fonctionnalité de calendrier simulée.
   
**État :** base préparée et testée localement. Pas encore déployée ni authentifiée dans le compte Cloudflare de Damien. Ne pas importer de planning professionnel avant validation de la protection Access.

## Contenu
- Worker HTTP et endpoint en lecture seule `/api/health`.
- Accueil adaptatif, thèmes automatique/clair/sombre, indicateurs serveur et base fondés sur des vérifications réelles.
- Manifest PWA, service worker minimal sans cache des données et icônes originales.
- Migration SQLite / D1 de métadonnées (aucune table d'événements avant V0.2).
- Tests Node sans dépendances ; aperçu local avec SQLite mémoire.

## Test sur ordinateur (optionnel)
Node >=22.13 (24 recommandé). `npm test` puis `npm run preview`; ouvrir http://127.0.0.1:8787/. La base de l'aperçu est en mémoire et ne représente PAS un déploiement D1. Le test browser-smoke.py nécessite Playwright et Chromium installés et le serveur actif ; il n'a pas pu tourner dans l'environnement de préparation.

## Déploiement gratuit — iPhone
1. Créer sur https://github.com/new le dépôt **privé** dams-calendar et initialiser avec README. Autoriser l'intégration GitHub à accéder à ce seul dépôt. Créer une branche feature/v0.1, y déposer la base, ouvrir une PR vers main. Merger seulement après revue.
2. Sur https://dash.cloudflare.com/ : vérifier que Workers est sur l'offre Free. Menu Storage & Databases > D1 SQL Database > Create database ; créer `dams-calendar-db`. Copier son identifiant non secret (pas de jeton API).
3. Dans `wrangler.jsonc`, ajouter l'entrée D1 après la section assets : 
   `"d1_databases": [{"binding":"DB","database_name":"dams-calendar-db","database_id":"ID-REEL","migrations_dir":"migrations"}]`.
   Le JSON doit comporter une virgule entre assets et d1_databases. Ne jamais coller une clé API/token dans le dépôt.
4. Dans D1 > dams-calendar-db > Console, exécuter le contenu de migrations/0001_init.sql, puis `SELECT * FROM app_meta;`. Vérifier schema_version = 1.
5. Workers & Pages > Create application > Import a repository > GitHub, choisir dams-calendar uniquement, production main, nom du Worker dams-calendar, racine du dépôt. Build command `npm test`, deploy command `npx wrangler deploy`, Node version 24 si nécessaire via variable NODE_VERSION. Ne pas passer sur un plan payant. Désactiver les builds des branches non production (aucune preview publique).
6. Une fois le Worker déployé, activer Cloudflare Access pour **ce Worker uniquement**, y compris ses domaines et previews, depuis ses réglages d'accès ou l'application Access directement associée au Worker. Créer une règle Allow limitée à ton adresse e-mail (identité vérifiée), pas de règle Bypass/Everyone. Utiliser One-time PIN si disponible. Ne pas modifier le réglage de compte global qui affecterait les anciens projets.
7. Tester avec une fenêtre Safari privée non connectée : le site ET /api/health doivent demander l'authentification ; connexion autorisée seulement avec ton identité. Si un lien de prévisualisation existe, vérifier qu'il n'est pas public. Ne pas ajouter de données personnelles tant que ces tests ne sont pas confirmés.
8. Ouvrir le site autorisé : serveur Connecté, base Connectée · schéma 1, service worker enregistré. Safari > Partager > Sur l'écran d'accueil > Ajouter. Vérifier ouverture en mode application, thème, bouton Vérifier et lisibilité.

## Documentation officielle
- https://developers.cloudflare.com/workers/ci-cd/builds/
- https://developers.cloudflare.com/d1/get-started/
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/choose-application-type/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/d1/platform/pricing/
- https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/

La V0.2 dépend de la validation de la V0.1 par Damien sur iPhone.
