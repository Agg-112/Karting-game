# Validation et benchmark — Kart Trainer

## Périmètre

Les mesures ont été exécutées avec Node.js 22.24.0 dans le sandbox Linux. Le jeu utilise Three.js/WebGL, mais **aucun GPU, navigateur graphique, FPS ou rasterisation WebGL réelle n’a été mesuré**. Les tests de rendu utilisent la scène Three.js réelle avec un renderer WebGL factice. Des aperçus logiciels avant et arrière du modèle ont aussi été inspectés pour détecter les assemblages évidents ; ils ne valident ni les matériaux WebGL ni les ombres GPU. Le patch Sonnet fourni a été appliqué sur `a2c7657`, puis corrigé. La version courante a été validée par **26 scripts, tous en exit=0**, sans reprendre les affirmations non exécutées du patch.

## Résultats physiques — médiane de trois exécutions

Protocole : `node test/benchmark.js`, 72 000 pas à 120 Hz, soit 600 secondes simulées sur la piste entière.

- Temps moyen : **0,003229408 ms/pas**.
- 95e percentile : **0,005744 ms/pas** ; 99e percentile : **0,006826 ms/pas**.
- Coût par image à 60 fps : **0,006458817 ms**, soit environ **0,0388 % d’un cœur** pour la physique.
- Construction médiane du tracé sur 1 000 constructions : **0,119492 ms**.
- Bot de résistance : 1 tour franchi, vitesse maximale 65,9 km/h, 24,4 s avec les quatre roues dehors, 51,4 s avec au moins une roue dehors et 49 pas de contact mural.
- Toutes les valeurs sont finies dans les trois exécutions ; le déplacement latéral reste borné à 8 m.

Le contrôle final après l’ajout de W mesure **0,003228 ms/pas** en moyenne, **0,005733 ms** au 95e percentile et **0,006456 ms** par image à 60 fps, soit environ **0,0387 % d’un cœur**. Après les détails visuels, le contrôle mesure **0,003314 ms/pas**, **0,005912 ms** au 95e percentile et **0,006628 ms** par image à 60 fps, soit environ **0,0398 % d’un cœur**. Après le correctif clavier, le contrôle mesure **0,003393 ms/pas**, **0,005966 ms** au 95e percentile et **0,006787 ms** par image à 60 fps, soit environ **0,0407 % d’un cœur**. Après la revue du menu et des profils, le contrôle mesure **0,003336 ms/pas**, **0,005916 ms** au 95e percentile et **0,006671 ms** par image à 60 fps, soit environ **0,0400 % d’un cœur**. Les trajectoires et temps des bots de référence sont inchangés. La médiane de trois nouvelles exécutions après les modes de conduite et les graphismes est de **0,003229408 ms/pas**, **0,005744 ms** au 95e percentile, **0,006826 ms** au 99e percentile et **0,006458817 ms** par image à 60 fps, soit **0,0387529 % d’un cœur**. Les trois bots franchissent un tour avec 24,4417 s à quatre roues dehors, 51,4167 s avec au moins une roue dehors, 49 contacts et 65,8975 km/h maximal ; ces sorties n’invalident plus un tour dans la version courante.

Ces mesures ne comprennent pas le rendu WebGL et ne garantissent pas les FPS sur un MacBook Air M2 avec 8 Go de RAM.

## Frein léger W — scénario comparatif

W applique 15 % de la commande de A, sans addition lorsque les deux touches sont enfoncées. Le transfert avant résulte des décélérations et des charges calculées pour chaque roue ; aucun appui ou poids artificiel n’est ajouté. Le protocole de `light-brake-test.js` accélère pendant 0,5 s, puis compare 0,5 s à braquage identique sur piste ouverte :

| Commande | Décélération | Charge avant | Rayon mesuré |
|---|---:|---:|---:|
| Simple lâcher de Q | 1,911 m/s² | 1 047,4 N | 66,2 m |
| **W seul** | **3,462 m/s²** | **1 139,8 N** | **61,6 m** |
| A à fond | 12,263 m/s² | 1 664,5 N | 70,8 m |

W ajoute donc **92,4 N** sur l’avant et **1,551 m/s²** de décélération par rapport au lâcher de Q dans ce scénario. La charge minimale reste de 244 N et aucune roue ne se bloque. A reste beaucoup plus fort et fait moins bien tourner dans ce cas précis. Ces mesures synthétiques ne garantissent ni un rayon inférieur dans tous les virages ni le comportement d’un kart réel.

## Rendu détaillé et budgets

Le tracé du Nürburgring reste strictement identique : **5 144,105957 m**, 1 029 points, demi-largeur 5,8 m et collision à 8 m. Les deux circuits procéduraux ajoutés utilisent les mêmes largeurs et collisions. L’asphalte et l’herbe utilisent des `DataTexture` procédurales avec relief et UV. Les bordures alternées ont un dessus à **0,085 m** et des flancs verticaux. Deux meshes de zones de sortie tondues couvrent la distance de la piste aux pneus, sans changer la surface physique. L’asphalte utilise désormais des textures **512×512** et un relief de **0,042**. Un ciel procédural de **561 sommets**, un disque solaire et un relief lointain de **258 sommets/768 indices** ont été ajoutés. Le ciel et le relief suivent le kart comme un décor d’horizon ; le rayon minimal de tout sommet de montagne est **359 m**, ce qui évite de traverser le Nürburgring dont le rayon maximal depuis son centre est 938,629 m. Le portique compte cinq feux rouges puis verts ; les panneaux et pieds de piste sont instanciés en deux appels de dessin.

Les arbres comptent **4 étages de conifères** à 20 segments radiaux et 3 segments de hauteur, **3 couronnes de feuillus**, avec des troncs à 12 segments et des couleurs déterministes. Leur coût est de **511 764 sommets instanciés par passe** et **8 appels de dessin**, sous le budget d’un million et 10 appels. Les ombres utilisent une carte **3072×3072** et un frustum de **120 m**. Toutes les pièces opaques du kart, du pilote et des arbres projettent et reçoivent les ombres ; le voile radial de contact est explicitement exclu pour éviter une double ombre.

Le kart utilise une peinture physique à vernis, du carbone texturé et **112 meshes** avec le pilote. Le pilote compte **8 membres articulés**. Le casque 32×20 a une visière sphérique teintée orientée vers l’avant et placée à l’extérieur de la coque, ainsi qu’un spoiler et trois entrées d’air arrière. Huit flancs de roues arrondis conservent le rayon physique. Chaque pneu ajoute **18 sculptures instanciées**, avec disque et étrier ; le volant est animé et une ombre de contact radiale est posée au sol. La fumée utilise 18 plans radiaux face à la caméra au lieu de sphères opaques.

Chaque mur visuel compte toujours trois pneus toroïdaux empilés avec un centre creux, un flanc interne sombre et un relief de caoutchouc procédural qui préserve les couleurs. Les sommets réels vérifient une hauteur totale de **0,850 m**, un rayon externe de **0,45 m** et une face interne à **8,000 m**. Leur coût reste de **1 722 490 sommets instanciés par passe** et **10 appels de dessin**. Les géométries uniques totalisent désormais **62 738 sommets**, **119 442 indices** et environ **1,958 Mio**. Aucun FPS GPU réel n’est déduit de ces comptes.

## Revue du patch Sonnet — menu, circuits et karts

Les 18 tests existants passaient après application du patch, mais ils ne couvraient pas les nouvelles fonctions. Quatre suites ont donc été ajoutées : `menu-test.js`, `kart-profiles-test.js`, `render-dispose-test.js` et `generated-tracks-test.js`.

| Défaut démontré | Avant correction | Après correction |
|---|---|---|
| Fuite au changement de configuration | 63 → 237 enfants de scène après trois cycles | **63 enfants à chaque cycle** |
| Meshes / géométries / textures actives | 205 → 379 / 111 → 117 / 13 | **205 / 111 / 13 stables** |
| Contrôles du menu | 6 défauts, puis flèches natives bloquées | **tous les contrôles passent** |
| Initialisation audio | rappelée à chaque touche de conduite | **une seule initialisation** |
| Ratio de vitesse Sprint | 1,0079 avec le patch initial | **1,0343** |
| Ratio de vitesse Endurance | 0,9936 avec le patch initial | **0,9597** |
| Sprint sur les circuits courts | tête-à-queue sur les deux tracés | **aucun sur les neuf combinaisons** |

Après les nouveaux décors et détails, trois cycles supplémentaires conservent exactement **64 enfants de scène, 231 meshes, 123 géométries et 15 textures actives**. Les compteurs de libération cumulés sont 684 géométries, 687 matériaux et 237 textures ; les ressources partagées peuvent être libérées plusieurs fois, le contrôle essentiel étant la stabilité des ressources actives.

La courbe de couple est maintenant évaluée à `rpm / topSpeedScale`, ce qui rend l’échelle de vitesse effective sans changer le Classique. Le profil Sprint initial à 110 % de puissance, 94 % de grip et 91 % de stabilité a été écarté après A/B. La version retenue conserve 190 kg, 100 % de puissance/grip/stabilité, 104 % d’échelle de vitesse et 96 % de freinage : **6,208 s pour 0–60 km/h et 121,140 km/h**, contre 6,750 s et 117,104 km/h pour le Classique.

Échap redevient une pause/reprise et R un reset sans ouverture du menu. Le bouton DÉPART masque immédiatement le menu, les flèches ne sont plus annulées dans les `<select>`, et les changements de configuration réinitialisent accumulateur et commande de direction. Les traces et fumées sont désormais libérées avec le kart.

### Géométrie des circuits ajoutés

| Circuit | Longueur | Points | Rayon minimal | Auto-intersections |
|---|---:|---:|---:|---:|
| Côte d’Azur | 816,861760 m | 720 | 19,504 m | 0 |
| Forêt | 939,587909 m | 720 | 21,760 m | 0 |

### Neuf combinaisons jouables

`generated-tracks-test.js` utilise la vraie physique et une direction binaire à 20 Hz. Les neuf tours ci-dessous se terminent avec **0 sortie, 0 contact mural et 0 tête-à-queue** :

| Circuit | Classique | Sprint | Endurance |
|---|---:|---:|---:|
| Nürburgring | 339,050 s | 338,858 s | 339,450 s |
| Côte d’Azur | 57,850 s | 57,375 s | 58,250 s |
| Forêt | 62,300 s | 61,917 s | 62,833 s |

Ces bots démontrent la jouabilité des scénarios testés, pas le comportement de tous les pilotes. **La météo, le streaming par chunks et la refonte graphique/physique demandés ne sont pas présents dans le patch corrigé.**

## Bots et validation du chronométrage

Le bot rapide de `sim-test.js` reste un test de résistance : il franchit la ligne mais sort largement de la piste. Dans la version courante, ces sorties n’invalident plus le tour et n’empêchent plus l’enregistrement d’un record si les checkpoints ordonnés sont franchis.

`test/game-test.js` injecte volontairement une sortie complète au checkpoint 10 : `timing.invalid` reste faux et le temps est bien sauvegardé. Le même test vérifie que le franchissement de la ligne en marche arrière reste rejeté, qu’un reset suivi d’un franchissement immédiat ne crée ni tour ni record partiel, et que le HTML ne contient plus `id="invalid"`.

`test/game-bot-test.js` utilise un bot prudent dans la vraie boucle de jeu. Il réussit un tour de **482,95 s**, avec les 64 checkpoints dans l’ordre, un record persisté, aucune roue hors piste et aucun contact mural. Sa vitesse maximale est de 45,84 km/h. Ce bot valide le chronométrage, pas la performance d’un pilote.

## A/B de l’inertie de lacet

À piste et bot identiques, le réglage de Claude `Iz = 125` donne deux tours de 372,8/372,2 s, 26,3 s à quatre roues dehors et 52 contacts. L’ancien réglage `Iz = 260` donne 383,3/384,0 s, 35,2 s à quatre roues dehors et 57 contacts. Les deux configurations produisent néanmoins des tours invalidés. L’A/B favorise 125 dans ce protocole, sans constituer une mesure d’un kart réel.

## Revue de la seconde version et assistance haute vitesse

La seconde version corrigait l’ordre avant/arrière des groupes de roues et ajoutait un contrôle de projection dans la caméra. Ces deux apports ont été conservés, le second étant adapté aux dimensions de `Physics.KART` et aux matrices monde réelles.

Elle ajoutait aussi une assistance automatique non désactivable entre 70 et 90 km/h : jusqu’à −55 % sur la limite de braquage, −40 % sur la vitesse de braquage et amortissement de lacet porté de 10 à 24. À 30 m/s et plein braquage, le test fourni faisait passer l’accélération latérale maximale de **1,55 g à 0,82 g**. Son scénario synthétique mesurait un lacet réduit de 0,52 à 0,25 rad/s et un déplacement latéral de 5,8 à 2,3 m.

Cette réduction artificielle de la réponse n’est pas une validation de réalisme pour un kart de loisir. Elle est néanmoins **conservée à la demande explicite de l’utilisateur**, dans les modes Normale et Facile, afin de rendre le clavier contrôlable à haute vitesse. Le menu permet de choisir entre ces deux modes, mais pas de désactiver séparément l’aide 70–90 km/h. Les bots de piste, qui restent sous 70 km/h, produisent exactement les mêmes résultats avec ou sans cette assistance.

## Stabilité clavier — retard de contre-braquage

`game-control-test.js` injecte des commandes binaires dans `Input.state`, puis exécute la **vraie boucle `game.js`**, le vrai `Physics.step` et le vrai circuit. Six profils combinent une réaction à 5 ou 10 Hz avec des gains de 4,5, 8 et 12, pendant 120 secondes simulées chacun. Ce test couvre le pré-filtrage que les bots de physique isolée court-circuitaient.

Avec le pré-filtrage initial à 6/s, une correction demandée à −1 n’arrivait encore qu’à **−0,232** dans la physique à **63,17 km/h**. Les taux 12, 20, 30 et la suppression du filtre ont été comparés sur les profils ; 20/s a été retenu pour leur robustesse et pour réduire aussi les contacts du bot analogique rapide.

| Mesure sur les 6 profils | Avant, 6/s | Après, 20/s |
|---|---:|---:|
| Tête-à-queue avec dérive supérieure à 45° | **6 / 6** | **0 / 6** |
| Temps avec quatre roues dehors | 87,050 s | **0 s** |
| Temps avec au moins une roue dehors | 109,425 s | **0 s** |
| Contacts muraux | 8 004 | **0** |
| Dérive maximale par profil | 179,41–180,00° | **5,04–6,69°** |
| Vitesse finale minimale | 0,054 km/h | **63,918 km/h** |

Dans ce correctif clavier isolé, seule la constante du pré-filtrage dans `game.js` changeait ; `physics.js`, le tracé, les collisions, W et l’aide 70–90 km/h étaient inchangés à cette étape. Les profils de karts documentés plus haut sont une évolution séparée. Le tour prudent reste valide à **482,953 s**, sans sortie ni contact.

Limites : à réaction extrême de 2 Hz, tous les réglages testés peuvent encore perdre le kart. Un freinage A maintenu à fond dans un virage peut également provoquer une dérive à basse vitesse. Le correctif réduit un retard mesuré ; il ne garantit ni une conduite sans erreur ni un comportement validé dans un vrai navigateur sur Mac.

## Mode de conduite Facile — A/B mesuré

Le menu propose **Facile** par défaut et **Normale**. La physique isolée reste en Normale par défaut. Facile applique `maxRPM=7000`, `gripSteer=14*gripScale`, `steerRate=1.5`, `steerReturn=8` et `yawDamping=60*stabilityScale`. Normale conserve `12500`, `18`, `3`, `5` et `10*stabilityScale`. Chaque changement de kart ou de mode restaure les valeurs de base avant application, ce qui évite les réglages résiduels. Cette assistance ne comprend aucun contrôle automatique de trajectoire ; le bot du mode Tutoriel est un module séparé, documenté ci-dessous.

`driving-assist-test.js` exécute 18 scénarios de 120 s dans la vraie boucle, avec trois gains à 10, 5 et 2 Hz pour chaque mode :

| Mesure agrégée | Normale | Facile |
|---|---:|---:|
| Dérive maximale à 10 Hz | 5,6310° | **3,0358°** |
| Dérive maximale à 5 Hz | 6,6864° | **3,0714°** |
| Têtes-à-queue à 2 Hz | 3 | **1** |
| Temps quatre roues dehors à 2 Hz | 42,2417 s | **7,3083 s** |
| Temps avec au moins une roue dehors à 2 Hz | 61,4583 s | **20,4167 s** |
| Contacts muraux à 2 Hz | 2 953 | **7** |
| Progression finale minimale à 2 Hz | 668,34 m | **1 339,98 m** |

À 5–10 Hz, les deux modes ont 0 tête-à-queue, 0 sortie et 0 contact. Le stress 2 Hz conserve donc un tête-à-queue en Facile : l’amélioration est nette mais n’est pas une garantie. Sur ligne droite, les vitesses Normale/Facile mesurées sont 117,104/68,519 km/h pour le Classique, 121,140/71,265 pour le Sprint et 112,386/65,768 pour l’Endurance. Le 0–60 km/h est inchangé.

## Tutoriel — trajectoire optimisée et bot à profil de kart

Le mode **Tutoriel** construit `js/tutorial.js` avec le circuit, le kart et l’assistance choisis. Le bot envoie uniquement `throttle`, `brake`, `lightBrake`, `reverse` et `steer` au même `Physics.step` à 120 Hz. Il ne modifie jamais directement l’état du kart. Q/W/A/Z et les flèches ne sont pas lus pour la conduite ; pause, reset, caméra et son restent disponibles. Les records joueur ne sont ni chargés ni écrits et la trajectoire verte est transmise à la minimap.

La ligne est obtenue par 90 passes de lissage élastique avec une marge latérale maximale de **4,2 m**. Le profil de vitesse utilise la courbure, les distances entre points, `gripScale`, `brakeMax`, la masse, `powerScale`, `maxRPM`, `topSpeedScale`, le rapport final et le rayon de roue. En Normale, le facteur latéral est `9,81*1,35*grip*0,26` et le plafond de profil `0,75` ; en Facile, ils deviennent `0,18` et `0,90`. Le freinage anticipé utilise un facteur `0,90`, réduit à `0,88` en Facile, et l’accélération de profil `4*powerScale*210/masse`. Le suivi utilise une anticipation de `4+0,55*vitesse`, bornée à **5–14 m**, un gain de direction de 4,5 et une quantification à **20 Hz**.

Les premiers prototypes analogiques nerveux et les marges de 4,65 m ont été rejetés après des sorties et contacts mesurés. Le réglage final à 20 Hz et 4,2 m passe les **18 combinaisons** avec **0 sortie partielle ou complète, 0 mur, 0 tête-à-queue** et des états finis. Le décalage latéral maximal mesuré de la ligne est **4,198530 m**. Le frein et l’accélérateur sont tous deux réellement sollicités dans chaque tour.

| Circuit | Kart | Normale, temps / vitesse max | Facile, temps / vitesse max |
|---|---|---:|---:|
| Côte d’Azur | Classique | 59,050 s / 90,428 km/h | 70,358 s / 60,811 km/h |
| Côte d’Azur | Sprint | 58,217 s / 94,015 km/h | 69,342 s / 63,253 km/h |
| Côte d’Azur | Endurance | 58,867 s / 86,712 km/h | 70,242 s / 58,294 km/h |
| Forêt | Classique | 65,233 s / 90,365 km/h | 77,800 s / 60,811 km/h |
| Forêt | Sprint | 64,467 s / 93,943 km/h | 76,717 s / 63,253 km/h |
| Forêt | Endurance | 64,758 s / 86,676 km/h | 77,433 s / 58,294 km/h |
| Nürburgring | Classique | 252,200 s / 90,434 km/h | 337,883 s / 60,811 km/h |
| Nürburgring | Sprint | 246,075 s / 94,041 km/h | 328,317 s / 63,253 km/h |
| Nürburgring | Endurance | 256,583 s / 86,730 km/h | 346,167 s / 58,294 km/h |

Ces temps partent de la position initiale à 8 m de la ligne. Le Sprint est le plus rapide dans les six groupes circuit/assistance et les masses transmises sont bien **210/190/225 kg**. La construction du bot mesure une médiane de **4,286 ms** et un maximum de **29,096 ms** sur les 18 exécutions Node ; ce n’est pas une mesure dans le navigateur.

`tutorial-game-test.js` exécute ensuite la vraie boucle `game.js` sur la Côte d’Azur avec le Sprint en Normale : **6 987 pas**, chrono de **55,199644 s** après le franchissement initial, **0 appel à `Input.state`**, **0 écriture `localStorage`**, `best=null`, 720 points de ligne transmis, 0 sortie, 0 mur et 0 tête-à-queue. Le même test vérifie que le mode Course lit toujours le clavier et ne construit aucun bot.

La ligne reste une **optimisation de démonstration validée sur ces scénarios**, pas une solution mathématiquement parfaite ni une garantie dans un navigateur réel ou dans toutes les conditions.

## Défauts trouvés puis corrigés localement

- Double gestion de la pause empêchant la reprise et risque de double boucle `requestAnimationFrame`.
- Voile de pause jamais affiché.
- Braquage visuel appliqué aux roues arrière au lieu des avant.
- Rayon, empattement et voies des roues visuelles différents de `Physics.KART`.
- Face interne des murs placée visuellement à 5,57 m au lieu de la collision à 8 m.
- Bandes de bord à 4,12 m et ligne de départ à 4 m au lieu de la demi-largeur physique de 5,8 m.
- Soleil et cible d’ombre fixes à l’origine sur un circuit de 5,1 km.
- Textes d’interface trompeurs sur le chronométrage, les aides et la température des pneus.

Les régressions sont couvertes par `browser-pause-test.js`, `render-geometry-test.js` et `game-bot-test.js`.

## Validation du démarrage

`start-test.js` reproduisait huit défauts : erreur audio interruptive, `started` jamais validé, voile persistant et absence de clic/focus. La version corrigée passe les contrôles Q avec audio bloqué, transmission à la physique, clic, masquage du voile et focus du canvas. Un cas supplémentaire reproduisait une panne de `Sound.update()` avant le rendu : le rendu et le compteur FPS sont désormais effectués avant l’audio, et toute erreur audio désactive seulement le son. `sound-test.js` valide le correctif de Claude sur le constructeur AudioContext, les oscillateurs, les paramètres et la reprise du contexte. `diagnostics-test.js` vérifie l’affichage des erreurs JavaScript. Aucun navigateur réel n’est disponible dans le sandbox : ces tests simulent le DOM et les événements, ils ne remplacent pas un essai Firefox ou Safari sur Mac.

## Coût géométrique au démarrage

| Version | Sommets | Indices | Tampons approximatifs |
|---|---:|---:|---:|
| Avant correction | 5 318 115 | 15 938 634 | 182,47 Mio |
| Après correction des bordures | 19 787 | 46 758 | 0,55 Mio |
| Après amélioration des pneus | 20 144 | 48 522 | 0,566 Mio |
| Après détails visuels complets | 61 360 | 114 126 | 1,90 Mio |
| Version courante avec ciel, départ et détails du kart | **62 738** | **119 442** | **1,958 Mio** |

Les bordures alternées sont générées uniquement sur leurs segments visibles. `geometry-cost-test.js` vérifie les deux bordures surélevées de 8 232 sommets chacune et impose moins de 100 000 sommets et 300 000 indices pour les géométries uniques. Il impose aussi moins de 2 millions de sommets et 10 appels pour les pneus, et moins d’un million de sommets et 10 appels pour les arbres à chaque passe. Ces budgets ne remplacent pas un essai GPU dans un vrai navigateur.

## Reproduire

```bash
node test/track-test.js
node test/wheel-axis-test.js
node test/game-test.js
node test/light-brake-test.js
node test/start-test.js
node test/sound-test.js
node test/diagnostics-test.js
node test/control-assist-test.js
node test/game-control-test.js
node test/driving-assist-test.js
node test/menu-test.js
node test/kart-profiles-test.js
node test/render-dispose-test.js
node test/generated-tracks-test.js
node test/fps-test.js
node test/browser-pause-test.js
node test/render-smoke.js
node test/render-geometry-test.js
node test/geometry-cost-test.js
node test/visual-detail-test.js
node test/graphics-test.js
node test/tutorial-test.js
node test/tutorial-game-test.js
node test/game-bot-test.js
node test/sim-test.js
node test/benchmark.js
```

## Limites et choix à valider

La physique reste une estimation ludique à trois degrés de liberté, pas un jumeau numérique homologué. Le Nürburgring est conservé et deux tracés plats originaux sont ajoutés. **La météo changeante et le chargement par chunks dans le champ visuel restent absents.** Les graphismes procéduraux sont enrichis, mais une refonte de type Gran Turismo et sa validation GPU ne sont pas revendiquées. La trajectoire du tutoriel est optimisée sur les 18 scénarios documentés, pas mathématiquement parfaite ou garantie dans toutes les conditions. Un essai visuel, clavier et de performance dans ton navigateur sur Mac reste nécessaire.
