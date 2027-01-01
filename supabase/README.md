# Données de démonstration

Ces fichiers décrivent un modèle local de données fictives.

- `schema.sql` crée les quatre tables, leurs relations et le suivi des révisions.
- `seed.sql` ajoute deux profils fictifs et des exemples de prières et de jeûnes.

Le schéma est prévu pour une base de test vide. Il ne constitue pas une migration d’une base existante. Les identifiants fictifs ne sont pas des comptes de connexion.

## Démonstration locale

Depuis le dossier du projet, `npm run test:database` charge les deux fichiers SQL dans PostgreSQL en mémoire. Le test écrit une prière fictive, la relit, la marque comme rattrapée et vérifie la révision. La base temporaire est fermée à la fin.

Ce test vérifie les échanges avec la base locale. Il ne teste aucune connexion à Supabase ni la synchronisation entre appareils.

Ces fichiers ne configurent ni les comptes, ni les droits d’accès, ni la synchronisation de Mon Deen. Une vérification professionnelle reste nécessaire avant d’utiliser des données personnelles ou de donner accès à un ami.
