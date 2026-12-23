# Rapport V0.1 — 23 décembre 2026
- Création du code et de la structure entièrement à neuf.
- Vérification officielle des offres gratuites GitHub, Workers, D1, Workers AI, Access, Workers Builds et Web Push iOS.
- npm test (Node 24) : 7/7 réussis. Base absente, schéma absent, erreur masquée, migration SQL réelle dans SQLite mémoire et idempotence, méthode interdite et route inconnue, HEAD / CSP / cache, manifest + dimensions icônes.
- Aperçu HTTP local : connexion SQLite réelle, réponse health 200, accueil, livraison manifest et script service worker, en-têtes CSP/no-store, route inconnue 404.
- Syntaxe JS vérifiée. Le test Chromium/Playwright n'a pas pu démarrer : Chromium exécutable absent dans l'environnement. Aucun test visuel ou Safari réel effectué.
- D1 distant, Access, déploiement Cloudflare, PR, installation iPhone : à réaliser. Le dépôt privé dams-calendar n'est pas encore visible par le connecteur GitHub.
- Aucun ancien projet modifié, aucun coût engagé, aucune donnée personnelle enregistrée dans le code.
- Phase V0.2 non commencée. Les tests de V0.1 ne sont pas déclarés intégralement validés avant contrôle distant/iPhone.

## V0.2 — 23 décembre 2026
- Douze tests Node réussis (SQLite mémoire), opérations CRUD et journal SQL, verrouillage, révisions, séparation des identités, vérification cryptographique RS256, refus des accès non configurés et origine CSRF, migration idempotente, dates Paris et changements d'heure.
- HTTP local : health 0.2.0 ready, liste initiale vide, POST réel dans SQLite local et événement relu par GET.
- Interface jour/semaine/mois, saisie des événements et mode sombre implémentés. Chromium absent de l'environnement : rendu visuel, interactions navigateur et Safari iPhone à vérifier.
- Mise à jour D1 et variables Access nécessaires avant usage distant. Aucun événement personnel entré. Aucun coût engagé. Déploiement, tests de production et V0.3 non réalisés.
