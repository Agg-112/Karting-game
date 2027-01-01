# Kart Trainer — circuits et karts

Jeu de kart 3D autonome, en français, utilisant Three.js r160 inclus localement. Décompressez l’archive puis ouvrez `index.html` dans un navigateur avec WebGL activé. Aucun serveur ou accès réseau n’est requis; le jeu n’importe pas de polices distantes. Le menu initial propose **trois circuits et trois karts**, avec des records séparés pour chaque combinaison.

## Commandes
- **Q** accélérer · **W** frein léger · **A** frein fort · **Z** reculer lorsque presque à l’arrêt
- **← / →** tourner · **C** caméra poursuite/embarquée
- **P / Échap** pause/reprise · **R** replacer · **M** couper/remettre le son

## Menu, circuits et karts

Choisis un circuit et un kart, puis clique sur **DÉPART** ou appuie sur **Entrée**. Q ne contourne plus le menu : il accélère uniquement pendant la course. Les flèches utilisent les sélecteurs natifs du navigateur. **P / Échap** conserve la pause et **R** replace le kart sans rouvrir le menu.

| Circuit | Origine | Longueur | Rayon minimal mesuré |
|---|---|---:|---:|
| Nürburgring GP | données cartographiques existantes | 5 144,106 m | 15,011 m |
| Côte d’Azur | tracé original procédural | 816,862 m | 19,504 m |
| Forêt | tracé original procédural | 939,588 m | 21,760 m |

Les deux nouveaux tracés sont plats et ne présentent aucune auto-intersection dans le test géométrique.

| Kart | Masse | Puissance | 0–60 km/h | Vitesse maximale mesurée | Frein / grip / stabilité |
|---|---:|---:|---:|---:|---|
| Classique | 210 kg | 100 % | 6,75 s | 117,10 km/h | 100 % / 100 % / 100 % |
| Sprint | 190 kg | 100 % | 6,21 s | 121,14 km/h | 96 % / 100 % / 100 % |
| Endurance | 225 kg | 93 % | 7,69 s | 112,39 km/h | 108 % / 108 % / 112 % |

Sprint reste plus rapide grâce à sa masse réduite et à son échelle de vitesse maximale de 104 %. Le profil initial à 110 % de puissance, 94 % de grip et 91 % de stabilité provoquait des tête-à-queue ; il a été corrigé après comparaison de plusieurs réglages. Les records sont enregistrés par circuit **et** par kart, avec migration de l’ancien record Nürburgring Classique.

## Frein léger W

Relâche **Q**, maintiens **W** brièvement à l’entrée du virage, puis dirige avec les flèches. W applique **15 % de la commande de frein A** et utilise les mêmes forces par roue et le même transfert de charge : il n’ajoute aucun poids artificiel. **A reste prioritaire** si les deux touches sont enfoncées. W ne fait pas reculer le kart à l’arrêt et le feu arrière s’allume avec W ou A.

Dans le scénario comparatif de `light-brake-test.js`, W ajoute **92,4 N** sur l’avant par rapport au simple lâcher de Q, **1,551 m/s²** de ralentissement supplémentaire et réduit le rayon mesuré de **66,2 m à 61,6 m**, sans blocage de roue. Ces valeurs décrivent ce scénario précis, pas tous les virages ni un kart réel mesuré.

## Physique et limites
Simulation à pas fixe de 120 Hz, châssis rigide à 3 degrés de liberté et quatre pneus indépendants. Elle inclut transfert de charge avant/arrière et gauche/droite, roue intérieure avec charge minimale, répartition combinée des forces longitudinales et latérales selon la capacité du pneu, direction Ackermann à l’avant, essieu arrière non directeur et aérodynamique estimée. L’inertie de lacet est fixée à 125 kg·m², sans mesure constructeur. Elle n’inclut ni flexion, ni dynamique séparée des roues motrices/embrayage/boîte. Ce sont des paramètres ludiques, pas des données homologuées de kart réel.

Le modèle initial donne environ 0–60 km/h en 6,75 s et 0–100 en 10,31 s dans l’essai de ligne droite du test. Le régime est directement imposé par vitesse de roue et rapport final (aucun embrayage simulé), et le couple moteur initial à bas régime est modeste. Modifier le couple sans essai pilote a dégradé le robot de validation, aussi la courbe originale a été conservée. Le chiffre dépend du protocole (départ arrêté, pas de frein, pleine accélération).

## Réalisme visuel

- **Nürburgring conservé :** son tracé reste identique à 5 144,106 m. Les trois circuits utilisent l’asphalte, l’herbe, le caoutchouc et le carbone avec textures procédurales et relief, sans ressource réseau. Les bordures ont un dessus surélevé à 0,085 m et des flancs verticaux ; les zones de sortie tondues vont de la piste aux pneus sans modifier leur physique.
- **Arbres et ombres :** conifères à 4 étages, feuillus à 3 couronnes, troncs à 10 segments et variations de vert. Les ombres utilisent une carte 3072×3072 et un frustum de 120 m.
- **Kart et pilote :** peinture à vernis physique rouge, jaune ou bleue selon le kart, éléments noirs brillants, carbone texturé, side-pods, direction à 3 branches et 99 pièces au total. Le pilote a 8 membres articulés ; le casque 32×20 possède une visière courbe teintée orientée vers l’avant, un spoiler et des entrées d’air arrière.
- **Pneus :** les roues du kart ont des flancs arrondis alignés sur leur rayon physique. Les murs conservent trois pneus empilés avec centre creux, un relief de caoutchouc procédural et une face interne à 8 m. Un feu arrière signale W et A.

Les marques de glisse et bouffées de fumée sont réutilisées en pool lors de dérive arrière. La validation du chrono exige des checkpoints ordonnés dans le sens avant. Les valeurs ne prétendent pas représenter un circuit ou un kart mesuré.

## Tests
Depuis le répertoire :
- `node test/track-test.js`
- `node test/sim-test.js`
- `node test/benchmark.js` (mesure physique uniquement; rasterisation WebGL réelle non mesurée)
- `node test/game-test.js`, `node test/render-smoke.js`, `node test/wheel-axis-test.js`, `node test/control-assist-test.js`
- `node test/game-control-test.js` (vraie boucle du jeu, réactions clavier retardées et tête-à-queue)
- `node test/menu-test.js` (sélection, DÉPART/Entrée, flèches natives, Échap et R)
- `node test/kart-profiles-test.js` (masses, accélérations, vitesses et restauration des profils)
- `node test/render-dispose-test.js` (absence de fuite lors des changements de circuit/kart)
- `node test/generated-tracks-test.js` (géométrie et neuf combinaisons circuit/kart jouables)
- `node test/light-brake-test.js` (frein W, transfert avant et comparaison de virage)
- `node test/start-test.js` (clavier, clic, focus et panne audio au démarrage)
- `node test/sound-test.js` (pannes AudioContext et reprise du contexte)
- `node test/diagnostics-test.js` (affichage des erreurs JavaScript)
- `node test/browser-pause-test.js` (ordre réel des événements clavier)
- `node test/fps-test.js` (calcul et réinitialisation du compteur FPS)
- `node test/render-geometry-test.js` (roues, pneus empilés, ombres, feu de frein, bords et voile de pause)
- `node test/visual-detail-test.js` (textures, bordures, zones de sortie, arbres, kart, pilote et casque)
- `node test/geometry-cost-test.js` (budgets géométriques et instanciés des pneus et arbres)
- `node test/game-bot-test.js` (bot prudent dans la vraie boucle de chronométrage)

Le bot de `sim-test.js` est un test de résistance rapide : il franchit la ligne, mais ses tours peuvent être invalidés par les sorties de piste. `game-bot-test.js` utilise un bot plus prudent et exige un tour sans sortie, les 64 checkpoints dans l’ordre et un record persisté.

Le benchmark historique de rendu Canvas ne mesure plus le rendu Three.js/WebGL; `render-smoke.js` vérifie le montage de scène, les roues directrices et la projection gauche dans la caméra avec un WebGL factice, sans rasterisation. Aucun essai visuel navigateur n’est revendiqué.

## Démarrage

Le menu initial demande une confirmation par **DÉPART** ou **Entrée**. Le focus est ensuite donné au canvas pour le clavier. L’audio n’est initialisé qu’une fois ; une panne audio désactive seulement le son et ne bloque ni le démarrage ni les frames. Les erreurs JavaScript non interceptées sont affichées dans le panneau d’erreur au lieu de laisser un écran silencieux.

## Démarrage sur machines limitées

Les bordures alternées ne génèrent que leurs segments visibles. `geometry-cost-test.js` impose moins de 100 000 sommets et 300 000 indices pour les géométries uniques, moins de 2 millions de sommets et 10 appels pour les pneus, et moins d’un million de sommets et 10 appels pour les arbres à chaque passe. La version actuelle mesure 61 360 sommets uniques, 1 722 490 sommets de pneus et 395 280 sommets d’arbres. Le coût réel des ombres 3072×3072 et le FPS GPU sur Mac ne sont pas mesurés par ce test.

## Limites du livrable issu du patch Sonnet

- **La météo changeante n’est pas implémentée** dans ce patch.
- **Le chargement limité au champ visuel n’est pas implémenté** : le circuit sélectionné est encore construit en entier. Les bordures visibles et le culling Three.js existant ne constituent pas un streaming par chunks.
- La refonte graphique « Gran Turismo » et la révision complète de la physique ne sont pas incluses. Ce livrable corrige et valide le **menu, les trois circuits et les trois profils de kart** reçus.
- Les changements de configuration libèrent les ressources testées, mais le coût GPU réel et les FPS sur Mac restent à mesurer dans un navigateur.

## Compteur FPS

Un indicateur discret en haut à gauche affiche les images réellement rendues par seconde, avec une moyenne actualisée toutes les 500 ms. Il affiche `— FPS` pendant la pause et réinitialise sa mesure à la reprise.

## Retard de direction clavier corrigé

Le défaut reproduit venait du pré-filtrage de `game.js`, pas de Q ni d’un changement de tracé : la commande était lissée à 6/s avant le second lissage de `physics.js`. À **63,17 km/h**, une correction demandée à **−1** n’arrivait encore qu’à **−0,232** dans la physique, ce qui retardait le contre-braquage. Le pré-filtrage est maintenant à **20/s** ; le modèle de pneus, le second lissage et l’aide 70–90 km/h sont inchangés.

`game-control-test.js` exécute la vraie boucle du jeu avec six profils binaires à 5 et 10 Hz. Avant : **6 tête-à-queue sur 6**. Après : **0 tête-à-queue, 0 sortie et 0 contact**, avec une dérive maximale de **5,04 à 6,69°**. Une réaction extrême de 2 Hz ou le maintien de A à fond dans un virage peut encore faire dériver le kart ; W reste le frein conseillé pour doser le ralentissement en entrée de virage.

## Direction et stabilité

Le nez et les roues directrices sont à +X ; le pilote et le train arrière sont à −X. La flèche gauche produit un lacet physique positif et une projection à gauche dans la caméra.

La limitation de braquage dépendant de la vitesse reste une **aide clavier documentée**. Une assistance progressive de stabilité s’active ensuite entre 70 et 90 km/h, puis conserve son plein effet au-dessus : elle réduit la limite de braquage jusqu’à 55 %, ralentit le braquage de 40 % et augmente l’amortissement de lacet de 10 à 24.

Cette aide vise explicitement la **jouabilité au clavier à haute vitesse**, pas la reproduction d’un équipement réel. Elle est automatique et non désactivable pour l’instant ; elle pourra être retirée ou rendue optionnelle lors d’une version ultérieure.
