# Architecture cible
Version de cadrage 23/12/2026. Aucune promesse de fonctionnalité déjà disponible hors V0.1.

## Stack
Interface HTML/CSS/JavaScript modules et PWA ; Worker JS (API et validation), D1 (SQL privé), GitHub privé, Cloudflare Access pour protéger le Worker entier, Workers AI Free optionnel. Pas de service payant ni de domaine acheté.
La première version n'utilise aucun framework pour rester légère. Bibliothèques métier à introduire/tester quand elles deviennent nécessaires.

## Modèle de données prévu
- user/settings : identité authentifiée, fuseau Europe/Paris, heures de réveil par type de jour, préparation, trajets travail/sport, détente, jours sport, horaires d'ouverture salle. Ne jamais écrire d'identité dans le dépôt.
- events : id, début/fin UTC, fuseau d'origine, titre, catégorie, verrouillage, source, version, paramètres de flexibilité.
- shifts : jour local, début/fin, type/repos, provenance et empreinte d'import, version. Unicité par utilisateur/date/segment. Remplacer uniquement la plage attestée par l'import ; ne pas effacer d'autres dates.
- imports : empreinte du document, provenance, plage, état, lignes ambiguës, conflit ; données reconnues uniquement. Document original traité sur appareil et non conservé par défaut.
- tasks, audit_log, notification_preferences et push_subscriptions.
- propositions chatbot : opération structurée, liste des changements et conflits, version calendrier ; confirmation explicite, revalidation et application transactionnelle.
Aucune clé secrète ni donnée d'utilisateur dans Git ou les journaux techniques. Requêtes préparées ; autorisation validée côté serveur avant toute lecture/écriture personnelle ; protection CSRF et validation des entrées. Export ICS et JSON/SQL privé récupérable ; Time Travel D1 7 jours Free.

## Import
PDF.js extrait texte + coordonnées ; à défaut rasterisation et OCR Tesseract.js local via worker navigateur, segmentation visuelle ligne/colonne. Photos/captures OCR, tableaux structurés CSV/TSV. Formats spécifiques à confirmer avec des exemples anonymisés. Associer le nom exact, valider date et horaires, classification configurable des ouvertures/fermetures/swings selon les règles de Damien, confiance et correction ciblée. Éviter les documents complets dans l'IA et les traces. Import atomique ; une ambiguïté ne doit pas supprimer un horaire existant. Imports identiques idempotents. Safari : plafonner dimensions et mémoire, traiter par page.

## Moteur
Fuseau Europe/Paris ; calcul en instants réels pour franchissements minuit et DST. Travail et verrouillages intouchables ; sommeil cible 8h, pas un diagnostic ni garantie de sommeil réel. Jour de repos après fermeture : repousser réveil ; jours travaillés : respecter début et trajet/préparation, signaler objectif impossible. Intervalles réservés de trajet/détente. Obligations fixes et explicites conflits ; sport 120 min plus trajets, jours choisis, recherche des trous dans l'intervalle éveillé et heures d'ouverture de salle, proposition alternative si aucune place. Sorties/tâches ensuite. Recalcul transactionnel limité à la fenêtre affectée, déterministe, idempotent ; conflits insolubles visibles. Versions/optimistic locking pour concurrentes écritures et revalidation.
Chatbot : intentions structurées, cloture des outils sur données du seul utilisateur, pas de mutation directe depuis texte modèle ; confirmation -> transaction après revalidation. Alternative gratuite déterministe par filtres et commandes, limites transparentes.
Notifications : Cron UTC avec conversion Europe/Paris, déduplication et reprise, pas de planification de fond fiable par navigateur seul. Web Push VAPID + service worker, permissions iOS sur demande utilisateur ; pas de garantie de livraison à la minute.
PWA : pas de cache personnel avant stratégie d'offline authentifiée, manifest et icônes ; le service worker ne reçoit pas de notifications en V0.1.

## Roadmap
V0.1 architecture et installation ; V0.2 événements et calendrier jour/semaine/mois ; V0.3 import ; V0.4 sommeil ; V0.5 sport ; V0.6 moteur ; V0.7 chatbot ; V0.8 notifications et installation iPhone ; V0.9 design, sécurité et performances ; V1.0 audit et stabilité. Chaque version : PR, test, preuve réelle, confirmation iPhone avant suivante.

## Limites
Free : Workers 100 000 requêtes/jour, 10ms CPU/appel ; D1 5 M lectures et 100 000 écritures de lignes/jour, 500 Mo/base et 5 Go compte, 7 jours Time Travel ; Workers Builds 3000 minutes/mois ; Workers AI 10 000 neurones/jour (certains modèles payants exclus) ; Access 50 utilisateurs. Quotas partagés au niveau du compte selon service. Les opérations échouent lorsqu'un quota Free est dépassé ; ne jamais activer Workers Paid. La consommation réelle dépend des requêtes, des modèles et usages des autres Workers.
