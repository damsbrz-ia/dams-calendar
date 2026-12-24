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

## V0.3 — 24 décembre 2026
- npm test : 18/18 tests Node réussis sur SQLite local, compilation des bibliothèques PDF et OCR locales réussie (assets individuels < 25 MiB).
- Chromium en viewport mobile 390×844, vrai document PDF synthétique : 3 jours importés, dont repos ; OCR Tesseract d'une image PNG du même planning : 3 jours déjà à jour, pas de doublon ; événement affiché, préférences et trajet relus après actualisation. Aucun appel réseau externe du navigateur pendant l'import de test.
- Test CSV, dates, classification, ambiguïtés, nuit, verrous, concurrence des événements manuels, isolation et journal SQL.
- Aucun document ni identité réelle inclus, aucun coût engagé. Le format réel McDonald’s, l'OCR Safari iPhone et la migration D1 distante restent à valider.

## V0.3.1 — Correctif connexion
- 22/22 tests Node et build assets réussis. Clé incorrecte et origine externe refusées avant création des tables, sessions aléatoires hachées, expiration, rotation d'empreinte, déconnexion révoquée, reprise d'un propriétaire unique et refus des bases ambiguës multi-propriétaires.
- Test d'intégration HTTP Worker sur SQLite mémoire avec le véritable vérificateur de production et la clé gardée hors dépôt : connexion sans secrets Access, lecture session, sauvegarde préférences, import d'un horaire fictif, lecture de l'événement, déconnexion et refus de l'ancienne session.
- Aucune migration D1 manuelle supplémentaire ; mise en production et Safari à valider. Aucune donnée personnelle ou clé privée dans Git.

- Test Chromium mobile réel : mauvaise clé refusée, bonne clé active le bouton import, session conservée après actualisation et déconnexion révoquée.

## V0.3.2
- 23 tests automatisés réussis, dont import fractionné et réimportation, verrouillage des plages et changement d’année.
- Import de bout en bout dans Chromium avec un véritable PDF professionnel fourni en privé : correspondance exacte avec la lecture manuelle, aucune ambiguïté et aucun doublon au second import. Le document et les horaires ne sont pas inclus dans le dépôt.
- Déploiement Cloudflare et validation sur Safari iPhone restent à effectuer.
