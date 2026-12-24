# Mise en service de la V0.2

Le code source peut être public ; les événements, les documents de travail, les identités et les secrets restent privés. Conserver les secrets dans le Worker Cloudflare, jamais dans Git.

## En cas de déploiement absent

1. Dans le Worker existant, ouvrir Settings > Builds > Git repository > Manage. Vérifier l'installation et l'autorisation de Cloudflare Workers & Pages dans GitHub, avec accès au dépôt de ce calendrier. Ne pas désinstaller une intégration partagée avec d'autres projets.
2. Branche de production : `main`. Commande de build : `npm test`. Commande de déploiement : `npx wrangler deploy`. Répertoire : `/`. Laisser les aperçus désactivés.
3. Après la reconnexion, une nouvelle fusion sur `main` déclenche normalement le build. Consulter Deployments > View build history et vérifier le commit ainsi que les journaux du build.
4. Ne pas relancer une migration déjà appliquée ni supprimer la base. Vérifier le schéma 2 et tester la création et la relecture d'un événement fictif sur Safari iPhone.
5. Vérifier que toute requête non authentifiée aux événements est refusée avant d'enregistrer un planning personnel.

Documentation officielle : https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/ et https://developers.cloudflare.com/workers/ci-cd/builds/troubleshoot/.
