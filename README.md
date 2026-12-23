# Dams Calendar — V0.2
Calendrier indépendant, privé et hébergé gratuitement sur Cloudflare Workers + D1.

## V0.2
- Jour, semaine (lundi à dimanche), mois, navigation et choix d'une date.
- CRUD d'événements, catégories, notes, verrouillage, déverrouillage explicite, suppression logique et historique SQL.
- Heures Europe/Paris ; stockage UTC, changements d'heure, heures ambiguës avec choix explicite.
- Données persistantes dans D1 et réservées à l'identité authentifiée ; aucun stockage local des événements.
- Interface responsive, thèmes clair/sombre et PWA.
- Alerte de chevauchement sur les événements chargés. Pas de réorganisation automatique avant V0.6. Événements horaires uniquement (pas de récurrences ni d'événement journée entière).

## Mise à jour depuis V0.1 (iPhone)
1. Vérifier que le compte Worker est Free. Ne pas modifier Second Brain OS.
2. Sur Cloudflare, Worker **dams-calendar** > Access, protéger tout le trafic avec une politique Allow limitée à ton e-mail, pas de Bypass. L'API est protégée indépendamment de cette configuration : elle refuse tout accès si la validation Access n'est pas configurée.
3. Dans Zero Trust > Settings, relever le Team domain (https://…cloudflareaccess.com). Dans Zero Trust > Access controls > Applications, éditer l'application liée à dams-calendar et relever son Application Audience (AUD) Tag dans Additional settings.
4. Workers & Pages > dams-calendar > Settings > Variables and Secrets : ajouter **TEAM_DOMAIN**, **POLICY_AUD** et **OWNER_EMAIL** (ton e-mail autorisé). Choisir Secret pour chacun, ne pas les committer. Aucun jeton API nécessaire. Le code préserve les variables tableau de bord avec keep_vars.
5. Dans D1 SQL Database > dams-calendar-db > Console, exécuter `migrations/0002_events.sql` avec les instructions de la PR. Si la console ne prend pas les blocs de trigger, utiliser le fichier via Wrangler (`npx wrangler d1 execute dams-calendar-db --remote --file migrations/0002_events.sql` sur un ordinateur autorisé). Vérifier `SELECT value FROM app_meta WHERE key='schema_version';` = 2.
6. Fusionner la PR V0.2 : Cloudflare Builds exécute npm test et npx wrangler deploy. Attendre la réussite du déploiement. Aucun déploiement de prévisualisation public.
7. Ouvrir https://dams-calendar.d-bidalliersou.workers.dev depuis Safari ; s'authentifier ; vérifier « Calendrier connecté et protégé ». Ajouter un événement de test, basculer les trois vues, recharger, modifier, verrouiller/déverrouiller, supprimer. Tester également fenêtre privée non authentifiée : accès rejeté, aucune donnée.
8. Ne conserver des données personnelles qu'après validation de ces contrôles.
   
## Développement local
Node 24. `npm test` ; `npm run preview` utilise une base SQLite mémoire et une identité fictive signée pour tester hors ligne. Aucun mode d'authentification simulée dans le Worker déployé. Le script test/browser-smoke.py demande Playwright et Chromium installés localement. Les tests Node n'utilisent ni Cloudflare ni des données réelles.

## Documentation
- https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/
- https://developers.cloudflare.com/workers/configuration/cloudflare-access/
- https://developers.cloudflare.com/d1/
- https://developers.cloudflare.com/workers/ci-cd/builds/
