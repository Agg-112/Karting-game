# Validation et benchmark — Kart Trainer

## Périmètre

Les mesures ont été exécutées avec Node.js 22.24.0 dans le sandbox Linux. Le jeu utilise Three.js/WebGL, mais **aucun GPU, navigateur graphique, FPS ou rasterisation réelle n’a été mesuré**. Les tests de rendu utilisent la scène Three.js réelle avec un renderer WebGL factice.

## Résultats physiques — médiane de trois exécutions

Protocole : `node test/benchmark.js`, 72 000 pas à 120 Hz, soit 600 secondes simulées sur la piste entière.

- Temps moyen : **0,003210 ms/pas**.
- 95e percentile : **0,005691 ms/pas** ; 99e percentile : **0,007371 ms/pas**.
- Coût par image à 60 fps : **0,006420 ms**, soit environ **0,0385 % d’un cœur** pour la physique.
- Bot de résistance : 1 tour franchi, vitesse maximale 65,9 km/h, 24,4 s avec les quatre roues dehors, 51,4 s avec au moins une roue dehors et 49 pas de contact mural.
- Toutes les valeurs sont finies dans les trois exécutions ; le déplacement latéral reste borné à 8 m.

Le contrôle final après l’ajout de W mesure **0,003228 ms/pas** en moyenne, **0,005733 ms** au 95e percentile et **0,006456 ms** par image à 60 fps, soit environ **0,0387 % d’un cœur**. Les trajectoires et temps des bots sont inchangés.

Ces mesures ne comprennent pas le rendu WebGL et ne garantissent pas les FPS sur un MacBook Air M2 avec 8 Go de RAM.

## Frein léger W — scénario comparatif

W applique 15 % de la commande de A, sans addition lorsque les deux touches sont enfoncées. Le transfert avant résulte des décélérations et des charges calculées pour chaque roue ; aucun appui ou poids artificiel n’est ajouté. Le protocole de `light-brake-test.js` accélère pendant 0,5 s, puis compare 0,5 s à braquage identique sur piste ouverte :

| Commande | Décélération | Charge avant | Rayon mesuré |
|---|---:|---:|---:|
| Simple lâcher de Q | 1,911 m/s² | 1 047,4 N | 66,2 m |
| **W seul** | **3,462 m/s²** | **1 139,8 N** | **61,6 m** |
| A à fond | 12,263 m/s² | 1 664,5 N | 70,8 m |

W ajoute donc **92,4 N** sur l’avant et **1,551 m/s²** de décélération par rapport au lâcher de Q dans ce scénario. La charge minimale reste de 244 N et aucune roue ne se bloque. A reste beaucoup plus fort et fait moins bien tourner dans ce cas précis. Ces mesures synthétiques ne garantissent ni un rayon inférieur dans tous les virages ni le comportement d’un kart réel.

## Rendu et budget des pneus

Les ombres utilisent une carte 2048×2048 et un frustum de 90 m centré sur le kart, au lieu de 300 m précédemment. Toutes les pièces du kart projettent et reçoivent les ombres ; la piste, les bordures et les pneus les reçoivent. Le feu arrière passe son émission de 0 à 1,8 avec W ou A.

Chaque mur visuel compte trois pneus toroïdaux empilés avec un centre creux et un flanc interne sombre. Les sommets réels vérifient une hauteur totale de **0,850 m**, un rayon externe de **0,45 m** et une face interne à **8,000 m**, alignée sur la collision. Le coût mesuré est de **1 722 490 sommets instanciés par passe** et **10 appels de dessin**, sous les budgets de 2 millions et 10 appels. Les géométries uniques totalisent 20 144 sommets et 48 522 indices, environ 0,566 Mio. Aucun FPS GPU réel n’est déduit de ces comptes.

## Bots et validation du chronométrage

Le bot rapide de `sim-test.js` franchise trois fois la ligne en 374,5 s, 371,9 s et 372,3 s. Ce test de résistance ne valide pas les checkpoints du jeu.

Dans la vraie boucle `game.js`, ce même bot rapide termine deux tours en **372,76 s et 372,22 s**, mais **les deux sont invalidés** : 26,32 s avec les quatre roues dehors, 56,27 s avec au moins une roue dehors et 52 pas de contact mural. Aucun record n’est enregistré.

`test/game-bot-test.js` utilise un bot plus prudent dans la vraie boucle de jeu. Il réussit un tour **valide de 482,95 s**, avec les 64 checkpoints dans l’ordre, un record persisté, aucune roue hors piste et aucun contact mural. Sa vitesse maximale est de 45,84 km/h. Ce bot valide le chronométrage, pas la performance d’un pilote.

## A/B de l’inertie de lacet

À piste et bot identiques, le réglage de Claude `Iz = 125` donne deux tours de 372,8/372,2 s, 26,3 s à quatre roues dehors et 52 contacts. L’ancien réglage `Iz = 260` donne 383,3/384,0 s, 35,2 s à quatre roues dehors et 57 contacts. Les deux configurations produisent néanmoins des tours invalidés. L’A/B favorise 125 dans ce protocole, sans constituer une mesure d’un kart réel.

## Revue de la seconde version et assistance haute vitesse

La seconde version corrigait l’ordre avant/arrière des groupes de roues et ajoutait un contrôle de projection dans la caméra. Ces deux apports ont été conservés, le second étant adapté aux dimensions de `Physics.KART` et aux matrices monde réelles.

Elle ajoutait aussi une assistance automatique non désactivable entre 70 et 90 km/h : jusqu’à −55 % sur la limite de braquage, −40 % sur la vitesse de braquage et amortissement de lacet porté de 10 à 24. À 30 m/s et plein braquage, le test fourni faisait passer l’accélération latérale maximale de **1,55 g à 0,82 g**. Son scénario synthétique mesurait un lacet réduit de 0,52 à 0,25 rad/s et un déplacement latéral de 5,8 à 2,3 m.

Cette réduction artificielle de la réponse n’est pas une validation de réalisme pour un kart de loisir. Elle est néanmoins **conservée à la demande explicite de l’utilisateur**, afin de rendre le clavier contrôlable à haute vitesse. L’interface et le README l’annoncent maintenant clairement comme une aide de jouabilité, non désactivable pour l’instant. Les bots de piste, qui restent sous 70 km/h, produisent exactement les mêmes résultats avec ou sans cette assistance.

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

Les bordures alternées sont désormais générées uniquement sur leurs segments visibles, au lieu de reconstruire toute la piste pour chaque bloc. `geometry-cost-test.js` vérifie aussi la présence des deux bordures de 4 116 sommets chacune et impose moins de 100 000 sommets et 300 000 indices pour toute la scène. Cette réduction d’environ 99,7 % corrige une cause probable de blocage initial sur Mac 8 Go, sans remplacer un essai dans un vrai navigateur.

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
node test/fps-test.js
node test/browser-pause-test.js
node test/render-smoke.js
node test/render-geometry-test.js
node test/geometry-cost-test.js
node test/game-bot-test.js
node test/sim-test.js
node test/benchmark.js
```

## Limites et choix à valider

La physique reste une estimation ludique à trois degrés de liberté, pas un jumeau numérique homologué. Le vrai Nürburgring, le rendu Three.js, les arbres, les tribunes, les fumées et la caméra embarquée sont des changements de périmètre par rapport à la demande initiale de circuit inventé et de décor minimal. Ils n’ont pas été supprimés pendant les corrections et doivent faire l’objet d’une validation utilisateur. Un essai visuel et de performance dans ton navigateur sur Mac reste nécessaire.
