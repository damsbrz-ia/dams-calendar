# Dams Calendar — V0.3.2
Calendrier personnel hébergé gratuitement sur Cloudflare Workers + D1. Code source public, données et secrets privés.

## Import de planning V0.3
- PDF texte (PDF.js), PDF scanné et photos/captures (Tesseract.js OCR français), CSV/TSV ou tableau collé. Toutes les bibliothèques sont embarquées et servies par le Worker, aucun document envoyé à une API externe. Seules les préférences de l'utilisateur et les journées reconnues sont écrites dans D1 privée.
- Saisir le nom exactement comme dans le planning. La date de référence aide pour les dates sans année et les en-têtes lundi-dimanche (lundi de la semaine). Les deux seuils d'ouverture et fermeture sont facultatifs ; sinon les types non explicites restent à préciser. Les préférences et le temps de trajet sont persistants ; utilisation du trajet par le moteur à partir de V0.4.
- Formats pris en charge : tableau tabulaire `Nom;Date;Début;Fin;Type` (date avec année recommandée) ou collectif `Nom;21/12/2026;22/12/2026;...` avec une ligne par salarié et cases `07:00-14:00`, `Repos`, ou type explicite. Pour les PDF/photos, les positions des mots servent à associer la ligne et les colonnes datées. Le document doit être lisible, non protégé ; aucune garantie de reconnaissance universelle. Jusqu’à quatre plages par jour, avec pauses et passages après minuit. Les heures ambiguës restent à corriger. Les dates non reconnues ne sont jamais interprétées comme repos.
- 15 Mo, PDF 8 pages, 31 jours identifiés maximum par import. Photos HEIC uniquement si Safari sait les décoder ; sinon utiliser PNG/JPEG. OCR local peut prendre du temps sur l’iPhone. Les horaires reconnus sont importés automatiquement, les problèmes identifiés sont affichés séparément. Les conflits avec des événements de travail existants non issus de l'import ou un événement verrouillé ne sont jamais écrasés.
- Unicité par propriétaire, date locale et indice de plage, nouvelle importation actualise uniquement les dates explicites ; repos explicite retire l'ancien shift importé et reste visible. Aucun doublon lors d'une réimportation identique ; journal des événements conservé.

## Déploiement depuis V0.2
1. Conserver le Worker et sa D1 existants, secrets Access inchangés. Ne pas supprimer la base ni modifier Second Brain OS.
2. Dans D1 > dams-calendar-db > Console, exécuter `migrations/0003_work_days.sql`. Vérifier `SELECT value FROM app_meta WHERE key='schema_version';` = 3. Si la console refuse les blocs de trigger, exécuter chaque instruction complète à part (CREATE TRIGGER ... END; entier), ou Wrangler sur une machine autorisée. Migration avant fusion ; brève indisponibilité possible de V0.2 jusqu'au nouveau déploiement.
3. GitHub : fusionner la PR V0.3. Cloudflare Builds sur main : install automatique des dépendances verrouillées, `npm test` (inclut copie locale des assets OCR/PDF), `npx wrangler deploy`, Node 24, previews désactivées. D1 et secrets maintenus. Ne pas passer sur un plan payant.
4. Safari iPhone : ouvrir le calendrier, vérifier connexion protégée, importer un planning fictif/anonymisé PDF puis une photo/capture, vérifier journée de repos, nuit, absence de doublon, réimport modifié et conservation d'un événement verrouillé. Vérifier l'accès non authentifié refusé avant données réelles.
5. En cas de fail du build, consulter Deployments > View Build History. Ne pas relancer une migration déjà appliquée. Voir `docs/deploiement.md`.

## Tests et développement
`npm ci`, `npm test`, `npm run preview`. Aperçu local avec SQLite mémoire et identité de test. `test/browser-import.py` vérifie PDF et OCR image fictifs dans Chromium mobile via Playwright/Pillow/ReportLab, et le stockage des préférences. Exécuter avec un serveur local actif, `CHROMIUM_PATH` facultatif et `TEST_URL`.

## Bibliothèques
PDF.js 6.5.438 (Apache-2.0), Tesseract.js 6.0.1 et Tesseract.js Core (Apache-2.0), modèle français @tesseract.js-data/fra 1.0.0. Build local des ressources, aucune API payante. Documentation https://github.com/mozilla/pdf.js et https://github.com/naptha/tesseract.js/blob/master/docs/local-installation.md. Cloudflare D1 batch transaction : https://developers.cloudflare.com/d1/worker-api/d1-database/ et limites : https://developers.cloudflare.com/workers/platform/limits/.

## Historique V0.2
## V0.2
- Jour, semaine (lundi à dimanche), mois, navigation et choix d'une date.
- CRUD d'événements, catégories, notes, verrouillage, déverrouillage explicite, suppression logique et historique SQL.
- Heures Europe/Paris ; stockage UTC, changements d'heure, heures ambiguës avec choix explicite.
- Données persistantes dans D1 et réservées à l'identité authentifiée ; aucun stockage local des événements.
- Interface responsive, thèmes clair/sombre et PWA.
- Alerte de chevauchement sur les événements chargés. Pas de réorganisation automatique avant V0.6. Événements horaires uniquement (pas de récurrences ni d'événement journée entière).


## Correctif V0.3.1 — Connexion privée sans configuration Access
Le propriétaire se connecte avec une clé d'accès aléatoire de 256 bits communiquée séparément. Le dépôt ne contient que son empreinte SHA-256, jamais la clé. Après validation, une session aléatoire indépendante de 30 jours est enregistrée sous forme d'empreinte dans D1 et transmise dans un cookie Secure/HttpOnly/SameSite Strict. Déconnexion révoque la session. Access reste une alternative si déjà configuré ; aucune vérification d'identité n'est supprimée.

La première connexion valide crée automatiquement les tables privées `dams_local_identity` et `dams_local_sessions` (et l'index d'expiration) via D1. Aucune migration manuelle ou modification de réglages Cloudflare supplémentaire. Le schéma métier reste en 3. S'il existe un seul propriétaire dans les données historiques, la connexion reprend son identifiant ; si plusieurs propriétaires existent sans association déjà réalisée, la connexion refuse la récupération automatique pour éviter de mélanger les données.

Conserver la clé dans un gestionnaire de mots de passe et ne jamais la partager. Si perdue ou compromise, une rotation nécessite de remplacer l'empreinte par une nouvelle via une PR ; les sessions de l'ancienne empreinte cessent de fonctionner. L'interface de changement de clé n'est pas encore disponible. Si Access protège le Worker en amont et impose sa propre connexion, cette protection n'est pas contournée. Ne jamais désactiver la protection du serveur en ajoutant un accès anonyme aux données.

## V0.3.2 — Plannings collectifs Easy@Work
Le lecteur détecte la grille, la période imprimée (dimanche à samedi, y compris au changement d’année), les noms sur plusieurs lignes, puis isole les cellules de la personne recherchée. Une case réellement vide dans une grille reconnue signifie repos. Le total imprimé sert à vérifier les heures. Si la grille ne correspond pas, le lecteur générique reste disponible. Les plages séparées deviennent des événements distincts. Les tables supplémentaires sont créées automatiquement au premier import authentifié : aucune manipulation D1 supplémentaire. Les données sources ne quittent pas le navigateur. Les photos floues, tableaux déformés et formats différents peuvent nécessiter une correction.
