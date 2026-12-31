# Mon Deen

[Ouvrir Mon Deen](https://lilegyy.github.io/mon-deen/)

Version du 31 octobre 2026 : carnet personnel en français pour découvrir les bases de l’islam. Le projet Révise STL reste dans son dossier d’origine.

## Dans l’application

### Prières et jeûne

Les rubriques **Mes prières** et **Mon jeûne** proposent des horaires solaires, une frise, des calendriers mensuels et annuels et un suivi des rattrapages. Les réglages permettent de choisir une école et d’ajuster séparément les angles de Fajr, de l’arrêt prudent du repas, de Isha et de la fin de Isha, ainsi que l’ombre de Asr, les décalages et le fuseau. Le lieu initial est Paris. Vérifie-le avant de commencer.

Le préréglage hanafite utilise 15° pour le début de Fajr et 18° pour le repère prudent du jeûne. La fin de Fajr est le lever du soleil. Les autres préréglages sont des conventions modifiables. Les temps de nécessité sont présentés avec les limites ordinaires lorsque le modèle les distingue. Les calculs et les repères de préférence restent approximatifs. Consulte une mosquée locale pour les avis et les exceptions. À haute latitude, les crépuscules peuvent être limités à une fraction de nuit. En l’absence de lever ou de coucher, certains horaires restent indisponibles.

Le journal démarre à la première ouverture de **Mes prières**. Les prières non renseignées après leur limite calculée deviennent des rattrapages à vérifier. Il est possible de les marquer accomplies, rattrapées ou exemptées. Les validations restent associées à leur date d’origine. Le journal est enregistré dans IndexedDB, séparément du cache hors connexion. La sauvegarde JSON de **Ma progression** inclut ce journal et sa restauration fusionne les entrées en conservant les entrées locales existantes. La conservation durable peut être demandée dans les réglages. Le navigateur peut néanmoins effacer les données du site. Exporte régulièrement une copie hors du navigateur.

Les jours de jeûne utilisent par défaut Oumm al-Qura, avec le calendrier islamique civil comme autre choix et une correction réglable de −2 à +2 jours. Vérifie les dates auprès de ta communauté. Les notifications facultatives fonctionnent lorsque Mon Deen est ouvert et si le navigateur les autorise. Elles ne sont pas garanties en arrière-plan.

- Vingt-sept leçons sourcées : fondements, noms d’Allah, pratique, écoles, salafiyya, Dalā’il al-Khayrāt et lecture de l’arabe.
- Atelier de 99 noms avec sens français, translittération et suivi.
- Atelier d’écriture : 28 lettres, modèles isolés / début / milieu / fin, 10 mots vocalisés et les noms d’Allah à repasser. Annuler un trait, effacer, cacher le modèle et imprimer une fiche.
- Espace distinct « Lire le Coran » : 14 étapes, 45 exercices avec aides à révéler, alphabet et points d’articulation, voyelles, sukūn, shadda, liaisons et premières règles de tajwid.
- Alphabet sonore : un enregistrement par lettre, bouton écouter / pause, réécoute et boucle. Schémas originaux de profil avec zone d’articulation surlignée, trois niveaux de gorge, vue du dessus pour ḍād et lām, repère nasal pour mīm et nūn.
- Al-Fātiḥa et al-Ikhlāṣ : 11 versets avec récitation d’al-Ḥuṣarī diffusée depuis EveryAyah, répétition en boucle et repères de lecture. Connexion nécessaire pour l’audio. Cadre pédagogique : Ḥafṣ d’après ʿĀṣim, sans lien avec le choix d’une école juridique.
- Comparaison des quatre écoles dans les fiches de pratique, avec filtre mémorisé ; aucune école choisie par défaut.
- Thème violet, lavande et ivoire.
- Une lecture guidée des Dalā’il al-Khayrāt : auteur, contenu, vocabulaire, rythme de lecture, avis attribués et distinction des sources.
- Un quiz corrigé par leçon et 181 cartes mémoire.
- Recherche, favoris, notes personnelles, suivi des leçons étudiées.
- Révision des cartes demain ou dans trois jours, avec révision libre toujours disponible.
- Sauvegarde dans le navigateur, export et restauration JSON.
- Affichage PC et téléphone, mode sombre, installation et cache hors connexion.

Les leçons sont des reformulations pédagogiques, pas des traductions littérales des textes. Les références sont consultables dans chaque leçon et dans Sources & repères. Les comparaisons exposent des positions usuelles et signalent les variantes sans prétendre recenser toutes les divergences. La fiche sur la salafiyya distingue points de vue internes et recherche historique. La liste de 99 noms est identifiée comme une liste pédagogique répandue, dont l’énumération n’est pas unanimement authentifiée.

## Ouvrir localement

Depuis ce dossier, lancer `python -m http.server 8767 --bind 127.0.0.1 --directory dist`, puis ouvrir http://127.0.0.1:8767. Un double-clic sur index.html permet de consulter l’application, mais l’installation et le fonctionnement hors connexion demandent HTTP local ou HTTPS.

## Publier sur GitHub Pages

Le code est conservé dans la branche `main`. GitHub Pages publie la branche `gh-pages`, qui contient directement le contenu de `dist/`. Les chemins sont relatifs. Aucun compte, serveur de données ou compilation n’est requis pour utiliser l’application. Le fichier `.nojekyll` conserve la publication statique telle quelle.

Pour une mise à jour : enregistrer les changements dans `main`, pousser cette branche, puis exécuter `git subtree push --prefix dist origin gh-pages`. La configuration locale de l’autre hébergement est exclue du dépôt.

## Ajouter une leçon

Les six leçons initiales sont dans `dist/content.js`. Les premiers parcours et références sont dans `dist/curriculum.js`, la fiche Dalā’il al-Khayrāt dans `dist/dalail.js`, les 99 noms dans `dist/names.js` et les 28 lettres dans `dist/arabic.js`. Chaque leçon possède un identifiant stable, un titre, une catégorie, une durée de lecture estimée, une description, des sections, des points essentiels, un exercice de réflexion, des sources, un quiz et des cartes. Les compteurs s’adaptent au nombre de leçons.

Conserver les identifiants existants et l’ordre des cartes déjà publiées pour préserver les progrès. Vérifier les sources de chaque nouveau contenu. Les suggestions d’organisation personnelle doivent rester distinctes des prescriptions religieuses. Les divergences doivent être attribuées et expliquées lorsqu’elles sont abordées.

Après une modification, incrémenter `VERSION` dans `dist/sw.js`. Ajouter les nouveaux fichiers nécessaires au cache `ASSETS`. Fermer les anciennes fenêtres pour permettre l’activation d’une mise à jour.

## Données et hors connexion

La progression est propre au navigateur et à l’adresse du site. Elle n’est pas synchronisée automatiquement. Exporter avant de changer d’appareil ou d’hébergement. La restauration fusionne les éléments ; pour un identifiant déjà présent, la valeur importée remplace celle du navigateur.

L’indication « Prêt hors ligne » confirme l’activation du cache de l’application. Les liens externes vers les sources demandent Internet. Les conditions de conservation du cache dépendent du navigateur. La progression ne mesure que l’activité d’apprentissage.

Les polices locales DM Sans et Noto Naskh Arabic, avec leurs licences sont conservées dans `dist/assets/fonts/`.

Le parcours de lecture vise le déchiffrage avant même la compréhension du vocabulaire. Les 28 enregistrements de lettres sont intégrés dans les fiches et diffusés depuis [L’Académie Langue Arabe](https://academielanguearabe.fr/blog-monde-arabe/langue/alphabet-arabe-audio/), avec attribution et lien de secours. Aucun fichier audio n’est copié dans le dépôt ni ajouté au cache hors connexion. Les exemples de voyelles a/i/ou n’ont pas d’audios séparés. Les récitations de deux sourates sont intégrées par verset. L’application ne reconnaît pas l’écriture ni la voix et ne certifie pas la récitation : l’apprentissage complet du Coran demande de pratiquer les passages inconnus, les arrêts et les cas particuliers avec correction orale.

Les schémas situent les points d’articulation ; la langue dessinée en position de référence ne représente pas le mouvement exact de chaque lettre. Les particularités de l’alif de prolongation, de wāw/yāʾ consonnes, de l’emphase et de la résonance nasale sont expliquées. Références : [cours d’Imam Faisal](https://imamfaisal.com/articulation/) et [chapitre des makhārij d’al-Jazariyyah](https://muslimlearn.com/jazariyyah/chapter-02.html).

Les données du parcours de lecture sont dans `dist/reading.js`, ses ateliers dans `dist/arabic-workshop.js` et leur présentation dans `dist/workshop.css`. Les anciens identifiants de leçons et de cartes sont conservés pour préserver les progrès. Les tracés sont temporaires et s’effacent lors d’un changement de modèle ou d’une navigation.

Les adresses audio des lettres sont dans `dist/letter-audio.js` (ordre des 28 lettres de `arabic.js`). Les schémas et leurs repères sont dans `dist/articulation.js`.

## Vérifications

Contrôles de la version initiale : intégrité des 15 leçons, 99 noms et 28 lettres ; navigation, recherche, quiz corrigé, cartes mémoire, choix d’école et retour à la comparaison, noms retenus conservés après rechargement, export JSON, mode sombre. Affichage initial vérifié à 390 px et sur ordinateur, sans débordement horizontal. Les modèles d’écriture sont typographiques, sans animation certifiée de l’ordre des traits. Aucun essai sur un iPhone physique ni relecture intégrale par un enseignant n’a été effectué.

Ajout du 31 octobre : `npm ci` puis `npm test` vérifient sans navigateur les 112 sélections de forme, les 10 mots, les 99 noms et Allah, le tracé et son annulation, les 14 étapes, les 45 exercices, les quiz, les commandes audio et la préservation d’une ancienne sauvegarde. Les 11 adresses audio répondent avec un fichier MP3. Ces tests utilisent un contexte de dessin simulé ; ils ne valident ni le rendu visuel, ni la qualité phonétique, ni les gestes sur un téléphone réel. La nouvelle interface n’a pas fait l’objet d’une vérification visuelle dans un navigateur.

Ajout audio et schémas : contrôles des 28 associations lettre/enregistrement, des 17 repères de localisation utilisés (ce n’est pas un décompte des makhārij traditionnels), de la lecture/pause/réécoute/boucle, du changement de lettre et des erreurs de lecture. Les 28 adresses externes ont répondu HTTP 200 avec le type audio/mpeg. Les lecteurs sont simulés dans les tests : la restitution sonore sur appareil et le rendu des schémas dans le navigateur restent à vérifier.
