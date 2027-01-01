# Synchronisation des pratiques — dossier de revue

## État

Le journal reste disponible dans IndexedDB. Chaque changement de prière, de jeûne ou de réglage est enregistré dans une file durable lors de la même transaction locale. Les changements rapprochés d’un même élément sont regroupés.

Le moteur dans `dist/sync.js` attend un transport fourni explicitement. `dist/supabase-transport.js` contient un adaptateur de données pour le schéma proposé. Il attend un client et un identifiant fournis par l’application. Aucun client distant n’est créé ici et le moteur ne démarre pas automatiquement. La page Account reste inactive. Aucun échange réel avec Supabase n’est effectué.

## Fonctionnement prévu

- Délai de regroupement de 1 seconde et lecture périodique toutes les 30 secondes lorsque le moteur est démarré.
- Nouvelle tentative après un échec et reprise à l’événement de retour en ligne.
- Chargement initial des pratiques locales dans la file au premier démarrage.
- Un appareil qui utilise encore les réglages par défaut ne les impose pas aux autres appareils.
- Accusés de réception associés à une séquence pour éviter d’effacer une modification plus récente.
- Les valeurs en cours d’envoi sont conservées localement. Après une réponse perdue, une nouvelle lecture peut reconnaître une écriture déjà effectuée et préserver les modifications suivantes.
- Les envois sont limités à 100 éléments par lot par défaut. Les lots suivants sont programmés automatiquement.
- Conflits conservés dans le journal de synchronisation jusqu’à une décision explicite.
- Les données de leçons et de cartes mémoire ne sont pas incluses.

Les éléments de la file sont identifiés par `prayer:AAAA-MM-JJ/prière`, `fast:AAAA-MM-JJ` ou `settings:preferences`. Une valeur nulle représente une suppression. Le réglage des rappels fait partie des préférences.

## Contrat du transport à compléter

`pull({device, cursor})` renvoie `{changes: [{key, value}], cursor}`, avec les changements dans l’ordre de leur application. Le curseur doit couvrir les changements renvoyés.

`push({device, changes})` reçoit des éléments `{key, sequence, base, value}`. Le transport doit comparer la valeur de départ à la valeur distante, reconnaître les répétitions d’une même opération et renvoyer `{accepted: [{key, sequence}], conflicts: [{key, value}]}`. Une valeur distante déjà égale à la valeur demandée peut être acquittée. Les écritures et cette comparaison doivent être cohérentes côté stockage.

Le moteur conserve les valeurs concurrentes. Le panneau « Modifications à départager », dans les réglages des horaires, permet de choisir une version. Le choix est refusé si les versions affichées ont changé entre-temps.

## Adaptateur proposé

L’adaptateur relit les lignes du profil à chaque cycle, par pages de 500. Il utilise les révisions pour détecter les mises à jour concurrentes et conserve les suppressions sous forme de lignes marquées. Cette première version ne gère pas les suppressions physiques ni un curseur incrémental côté serveur. Les écritures sont individuelles et peuvent être partiellement appliquées si une requête échoue. Une nouvelle lecture est alors nécessaire.

Le schéma `mon_deen`, les profils, les comptes et les accès du projet réel restent à faire valider. Le fichier d’adaptation n’est pas chargé ni raccordé à l’application par défaut.

## Vérification locale

`npm run test:sync` simule des journaux indépendants et un transport en mémoire. Les tests couvrent la lecture, les préférences initiales, les modifications pendant un envoi, une réponse perdue, une panne, un accusé ancien, les lots et les conflits. `npm test` lance également les autres tests du projet.

`npm run test:transport` exerce l’adaptateur avec un client Supabase simulé. Le test couvre un aller-retour, un conflit, une suppression logique et les réglages. Il ne valide pas les échanges avec un projet hébergé.

Avant une utilisation réelle, il reste à faire examiner et développer le raccordement distant, la gestion des comptes et la conservation côté serveur. Le schéma SQL existant ne réalise pas ces opérations à lui seul.

## Limites de cette version

- Les tests utilisent uniquement des données fictives et des services simulés. Ils ne démontrent pas le fonctionnement sur un projet Supabase hébergé.
- La lecture complète peut devenir coûteuse avec plusieurs années de journal. Un mécanisme de lecture incrémentale reste à concevoir.
- Les conflits sont conservés dans le journal local. Le panneau de résolution est disponible dans les réglages des horaires.
- Une sauvegarde exportée du journal ne remplace pas une sauvegarde de la file de synchronisation. Ne pas effacer les données du navigateur avant d’avoir organisé une sauvegarde adaptée.
