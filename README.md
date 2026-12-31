# Kart Trainer — Nürburgring GP-Strecke

Jeu de kart 3D autonome, en français, utilisant Three.js r160 inclus localement. Décompressez l’archive puis ouvrez `index.html` dans un navigateur avec WebGL activé. Aucun serveur ou accès réseau n’est requis; le jeu n’importe pas de polices distantes.

## Commandes
- **Q** accélérer · **A** freiner · **Z** reculer lorsque presque à l’arrêt
- **← / →** tourner · **C** caméra poursuite/embarquée
- **P / Échap** pause/reprise · **R** replacer · **M** couper/remettre le son

## Test minimal des entrées

Ouvre **`TEST-CLAVIER.html`** dans Chrome, Firefox ou Safari. Cette page autonome ne charge aucun script externe et ne contient ni jeu, ni canvas, ni WebGL. Clique le grand bouton : il doit devenir vert. Clique ensuite dans le champ de texte et tape **Q** : le caractère doit apparaître.

- Si le bouton ne change pas et si le champ refuse le texte, les entrées n’atteignent pas le contenu du navigateur.
- Si ces deux contrôles natifs fonctionnent mais que les compteurs restent à zéro, le problème concerne les écouteurs d’événements.
- Si tout fonctionne, la page minimale écarte un blocage général du navigateur et permet de comparer avec le jeu.

## Diagnostic clavier temporaire

Cette version est un **outil de diagnostic, pas un correctif**. Son encadré jaune fonctionne indépendamment de l’initialisation du jeu. Clique dans cet encadré, maintiens **Q** pendant deux secondes, puis envoie une capture de toutes les lignes affichées.

- `keydown: 0` : les touches n’atteignent pas la page.
- `keydown` augmente mais `Q=0` : l’événement arrive, mais sa transmission à Input est bloquée.
- `Q=1` avec vitesse `000` : la commande arrive ; il faut examiner la boucle de jeu ou la physique.
- La ligne `Erreurs` et le focus de la page donnent des indices supplémentaires. Contrairement aux tests automatisés, cet encadré observe les événements réels du navigateur sur la machine.

## Physique et limites
Simulation à pas fixe de 120 Hz, châssis rigide à 3 degrés de liberté et quatre pneus indépendants. Elle inclut transfert de charge avant/arrière et gauche/droite, roue intérieure avec charge minimale, répartition combinée des forces longitudinales et latérales selon la capacité du pneu, direction Ackermann à l’avant, essieu arrière non directeur et aérodynamique estimée. L’inertie de lacet est fixée à 125 kg·m², sans mesure constructeur. Elle n’inclut ni flexion, ni dynamique séparée des roues motrices/embrayage/boîte. Ce sont des paramètres ludiques, pas des données homologuées de kart réel.

Le modèle initial donne environ 0–60 km/h en 6,75 s et 0–100 en 10,31 s dans l’essai de ligne droite du test. Le régime est directement imposé par vitesse de roue et rapport final (aucun embrayage simulé), et le couple moteur initial à bas régime est modeste. Modifier le couple sans essai pilote a dégradé le robot de validation, aussi la courbe originale a été conservée. Le chiffre dépend du protocole (départ arrêté, pas de frein, pleine accélération).

L’affichage comporte des marques de glisse et bouffées de fumée réutilisées en pool lors de dérive arrière. La validation du chrono exige des checkpoints ordonnés dans le sens avant. Les valeurs ne prétendent pas représenter un circuit ou un kart mesuré.

## Tests
Depuis le répertoire :
- `node test/track-test.js`
- `node test/sim-test.js`
- `node test/benchmark.js` (mesure physique uniquement; rasterisation WebGL réelle non mesurée)
- `node test/game-test.js`, `node test/render-smoke.js`, `node test/wheel-axis-test.js`, `node test/control-assist-test.js`
- `node test/start-test.js` (démarrage direct, clavier, clic, focus, arrière-plan/premier plan et pannes audio)
- `node test/sound-test.js` (pannes AudioContext et reprise du contexte)
- `node test/diagnostics-test.js` (affichage des erreurs JavaScript)
- `node test/input-diagnostics-test.js` (diagnostic visuel indépendant du jeu)
- `node test/minimal-input-test.js` (page native autonome sans jeu ni ressource externe)
- `node test/browser-pause-test.js` (ordre réel des événements clavier)
- `node test/fps-test.js` (calcul et réinitialisation du compteur FPS)
- `node test/render-geometry-test.js` (roues, murs, bords et voile de pause dans la scène Three.js)
- `node test/geometry-cost-test.js` (budget géométrique au démarrage et bordures visibles)
- `node test/game-bot-test.js` (bot prudent dans la vraie boucle de chronométrage)

Le bot de `sim-test.js` est un test de résistance rapide : il franchit la ligne, mais ses tours peuvent être invalidés par les sorties de piste. `game-bot-test.js` utilise un bot plus prudent et exige un tour sans sortie, les 64 checkpoints dans l’ordre et un record persisté.

Le benchmark historique de rendu Canvas ne mesure plus le rendu Three.js/WebGL; `render-smoke.js` vérifie le montage de scène, les roues directrices et la projection gauche dans la caméra avec un WebGL factice, sans rasterisation. Aucun essai visuel navigateur n’est revendiqué.

## Démarrage

Le jeu est **actif dès l’ouverture**, sans écran « Prêt à rouler » ni verrou de démarrage. Utilise **Q** pour accélérer et les flèches pour diriger. Clique sur la scène si le clavier ne répond pas : cela donne le focus au canvas et initialise l’audio. Le rendu et le compteur FPS sont effectués avant l’audio : une panne audio désactive seulement le son et ne bloque pas les frames. Les erreurs JavaScript non interceptées sont affichées dans le panneau d’erreur au lieu de laisser un écran silencieux.

Le passage de l’onglet en arrière-plan suspend temporairement le jeu et le son ; le retour au premier plan les réactive sans effacer une pause manuelle. Le chrono ne part pas avec Q : il démarre au franchissement de la ligne de départ, située environ 8 m devant la position initiale.

## Démarrage sur machines limitées

Les bordures alternées ne génèrent que leurs segments visibles. `geometry-cost-test.js` vérifie leur présence et impose un budget maximal de 100 000 sommets et 300 000 indices pour toute la scène.

## Compteur FPS

Un indicateur discret en haut à gauche affiche les images réellement rendues par seconde, avec une moyenne actualisée toutes les 500 ms. Il affiche `— FPS` pendant la pause ou en arrière-plan et réinitialise sa mesure à la reprise.

## Direction et stabilité

Le nez et les roues directrices sont à +X ; le pilote et le train arrière sont à −X. La flèche gauche produit un lacet physique positif et une projection à gauche dans la caméra.

La limitation de braquage dépendant de la vitesse reste une **aide clavier documentée**. Une assistance progressive de stabilité s’active ensuite entre 70 et 90 km/h, puis conserve son plein effet au-dessus : elle réduit la limite de braquage jusqu’à 55 %, ralentit le braquage de 40 % et augmente l’amortissement de lacet de 10 à 24.

Cette aide vise explicitement la **jouabilité au clavier à haute vitesse**, pas la reproduction d’un équipement réel. Elle est automatique et non désactivable pour l’instant ; elle pourra être retirée ou rendue optionnelle lors d’une version ultérieure.
