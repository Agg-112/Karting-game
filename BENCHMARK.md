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

Ces mesures ne comprennent pas le rendu WebGL et ne garantissent pas les FPS sur un MacBook Air M2 avec 8 Go de RAM.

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

`start-test.js` compare l’ancienne version `56bb73c` à la version sans écran de démarrage : l’ancienne échoue à sept contrôles de démarrage direct, la nouvelle les passe tous. Le jeu est actif dès la première frame, le canvas reçoit le focus à l’initialisation et un `pointerdown` sur la scène initialise l’audio. Les contrôles Q avec audio bloqué, transmission à la physique et panne de `Sound.update()` passent également : le rendu et le compteur FPS sont effectués avant l’audio, et toute erreur audio désactive seulement le son. `sound-test.js` valide le correctif de Claude sur le constructeur AudioContext, les oscillateurs, les paramètres et la reprise du contexte. `diagnostics-test.js` vérifie l’affichage des erreurs JavaScript. Aucun navigateur réel n’est disponible dans le sandbox : ces tests simulent le DOM et les événements, ils ne remplacent pas un essai Firefox ou Safari sur Mac.

Un scénario A/B reproduit ensuite le blocage de Q après `visibilitychange` : avant correction, le passage en arrière-plan puis au premier plan laissait le jeu en pause, Q n’atteignait pas la physique et le son ne reprenait pas. Après correction, l’arrière-plan suspend seulement temporairement la boucle ; le retour au premier plan réinitialise le delta de temps, réactive le rendu et le son, et Q accélère de nouveau. `browser-pause-test.js` vérifie aussi qu’une pause manuelle avec P est préservée. Les 15 scripts de validation passent après ce correctif. Le benchmark physique exécuté lors de la validation finale mesure 0,003360 ms/pas en moyenne, 0,005735 ms au 95e percentile et 0,006719 ms par image à 60 fps, soit environ 0,0403 % d’un cœur ; il ne mesure toujours pas le GPU.

## Coût géométrique au démarrage

| Version | Sommets | Indices | Tampons approximatifs |
|---|---:|---:|---:|
| Avant correction | 5 318 115 | 15 938 634 | 182,47 Mio |
| Après correction | 19 787 | 46 758 | 0,55 Mio |

Les bordures alternées sont désormais générées uniquement sur leurs segments visibles, au lieu de reconstruire toute la piste pour chaque bloc. `geometry-cost-test.js` vérifie aussi la présence des deux bordures de 4 116 sommets chacune et impose moins de 100 000 sommets et 300 000 indices pour toute la scène. Cette réduction d’environ 99,7 % corrige une cause probable de blocage initial sur Mac 8 Go, sans remplacer un essai dans un vrai navigateur.

## Reproduire

```bash
node test/track-test.js
node test/wheel-axis-test.js
node test/game-test.js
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

La physique reste une estimation ludique à trois degrés de liberté, pas un jumeau numérique homologué. Le vrai Nürburgring, le rendu Three.js, les arbres, les tribunes, les fumées et la caméra embarquée sont des changements de périmètre par rapport à la demande initiale de circuit inventé et de décor minimal. Ils n’ont pas été supprimés pendant les corrections et doivent faire l’objet d’une validation utilisateur. Un essai visuel et de performance dans Firefox ou Safari sur Mac reste nécessaire.
