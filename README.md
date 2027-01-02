# Kart Trainer — circuits, karts et conduite assistée

Jeu de kart 3D autonome, en français, avec Three.js r160 inclus localement. Décompressez l’archive puis ouvrez `index.html` dans un navigateur avec WebGL activé. Aucun serveur ni accès réseau n’est requis. Le menu propose **trois circuits, trois karts, deux modes de conduite et deux modes de jeu — Course libre ou Tutoriel** — avec des records séparés par circuit et par kart.

## Commandes

- **Q** accélérer · **W** frein léger · **A** frein fort · **Z** reculer lorsque presque à l’arrêt
- **← / →** tourner · **C** caméra poursuite/embarquée
- **P / Échap** pause/reprise · **R** replacer · **M** couper/remettre le son

## Menu, circuits et karts

Choisis un circuit, un kart, un mode de jeu et un mode de conduite, puis clique sur **DÉPART** ou **LANCER LE TUTORIEL**, ou appuie sur **Entrée**. Q ne contourne pas le menu. Les flèches utilisent les sélecteurs natifs du navigateur. **P / Échap** conserve la pause et **R** replace le kart sans rouvrir le menu.

| Circuit | Origine | Longueur | Rayon minimal mesuré |
|---|---|---:|---:|
| Nürburgring GP | données cartographiques existantes | 5 144,106 m | 15,011 m |
| Côte d’Azur | tracé original procédural | 816,862 m | 19,504 m |
| Forêt | tracé original procédural | 939,588 m | 21,760 m |

Les tracés sont plats. Les deux circuits originaux ne présentent aucune auto-intersection dans le test géométrique. Le tracé du Nürburgring n’a pas été modifié.

| Kart | Masse | 0–60 km/h | Vitesse maximale en Normale | Frein / grip / stabilité |
|---|---:|---:|---:|---:|
| Classique | 210 kg | 6,75 s | 117,10 km/h | 100 % / 100 % / 100 % |
| Sprint | 190 kg | 6,21 s | 121,14 km/h | 96 % / 100 % / 100 % |
| Endurance | 225 kg | 7,69 s | 112,39 km/h | 108 % / 108 % / 112 % |

Les records sont enregistrés par circuit **et** par kart, avec migration de l’ancien record Nürburgring Classique. Les deux modes de conduite partagent le record d’un même couple circuit/kart.

## Mode Tutoriel — bot de démonstration

Dans le sélecteur **Mode**, choisis **Tutoriel · bot de démonstration**, puis **LANCER LE TUTORIEL**. Le bot utilise le circuit, le kart et le mode Facile/Normale choisis dans le menu. Il passe par le même `Physics.step` à 120 Hz que le joueur : aucune téléportation, aucune modification directe de la vitesse ou de la position et aucune physique parallèle.

- Une ligne de course lissée est calculée dans une marge latérale maximale de **4,2 m**. Le profil de vitesse anticipe les virages avec le grip, la masse, le freinage, la puissance et le régime maximal du kart sélectionné.
- Le contrôleur suit cette ligne avec une distance d’anticipation de **5 à 14 m**. La direction est quantifiée à **20 Hz**, comme au clavier ; l’accélérateur et le frein sont modulés à 120 Hz.
- La trajectoire apparaît en **vert sur la minimap** et le HUD indique le kart piloté par le bot.
- **Q/W/A/Z et les flèches ne pilotent pas le kart pendant le tutoriel**. Pause, reset, caméra et son restent disponibles.
- Le chrono de démonstration fonctionne, mais **aucun record joueur n’est chargé, modifié ou enregistré**.

Il s’agit d’une **trajectoire optimisée de démonstration**, pas d’une ligne mathématiquement parfaite garantie dans toutes les situations. `tutorial-test.js` valide les **18 combinaisons** — 3 circuits × 3 karts × 2 modes de conduite — avec **0 sortie, 0 contact mural, 0 tête-à-queue** et des états finis. Les temps ci-dessous partent de la position initiale à 8 m de la ligne et comprennent donc ce départ :

| Circuit | Kart | Normale | Facile |
|---|---|---:|---:|
| Côte d’Azur | Classique | 59,050 s | 70,358 s |
| Côte d’Azur | Sprint | 58,217 s | 69,342 s |
| Côte d’Azur | Endurance | 58,867 s | 70,242 s |
| Forêt | Classique | 65,233 s | 77,800 s |
| Forêt | Sprint | 64,467 s | 76,717 s |
| Forêt | Endurance | 64,758 s | 77,433 s |
| Nürburgring | Classique | 252,200 s | 337,883 s |
| Nürburgring | Sprint | 246,075 s | 328,317 s |
| Nürburgring | Endurance | 256,583 s | 346,167 s |

Le Sprint est le plus rapide dans chaque groupe, ce qui vérifie que les différences de profil sont bien prises en compte. `tutorial-game-test.js` vérifie aussi la vraie boucle `game.js` : kart du menu transmis au bot, clavier joueur ignoré, ligne transmise au renderer et **0 écriture `localStorage`**.

## Mode Facile ou Normale

**Facile** est le choix initial du menu. Il privilégie la stabilité au clavier et plafonne la vitesse. **Normale** conserve les réglages et les performances précédents. Changer de kart ou de mode réinitialise les paramètres de base : les réglages ne s’accumulent pas.

| Paramètre | Normale | Facile |
|---|---:|---:|
| Régime maximal de base | 12 500 tr/min | 7 000 tr/min |
| Réponse de direction `gripSteer` | 18 | 14 × grip du kart |
| Vitesse de braquage | 3 | 1,5 |
| Retour du volant | 5 | 8 |
| Amortissement de lacet | 10 × stabilité | 60 × stabilité |

L’échelle de vitesse propre à chaque kart reste appliquée. Sur l’essai en ligne droite de 40 secondes, les vitesses maximales mesurées sont :

| Kart | Normale | Facile |
|---|---:|---:|
| Classique | 117,10 km/h | 68,52 km/h |
| Sprint | 121,14 km/h | 71,27 km/h |
| Endurance | 112,39 km/h | 65,77 km/h |

Le 0–60 km/h reste identique dans les deux modes, car le plafond intervient au-dessus de 60 km/h. L’aide progressive de stabilité entre **70 et 90 km/h** est conservée dans les deux modes, à la demande explicite de l’utilisateur.

`driving-assist-test.js` compare les deux modes dans la vraie boucle de jeu. Aux réactions 5–10 Hz, les deux modes terminent les scénarios sans sortie, mur ou tête-à-queue ; Facile réduit la dérive maximale de **5,63° à 3,04°** à 10 Hz et de **6,69° à 3,07°** à 5 Hz. Dans le stress volontaire à 2 Hz, les têtes-à-queue passent de **3 à 1**, le temps quatre roues dehors de **42,24 à 7,31 s** et les contacts muraux de **2 953 à 7**. Ce stress extrême ne garantit pas une conduite sans erreur.

## Frein léger W

Relâche **Q**, maintiens **W** brièvement à l’entrée du virage, puis dirige avec les flèches. W applique **15 % de la commande de frein A** avec les mêmes forces par roue et le même transfert de charge. **A reste prioritaire** si les deux touches sont enfoncées. W ne fait pas reculer le kart à l’arrêt et le feu arrière s’allume avec W ou A.

Dans le scénario comparatif de `light-brake-test.js`, W ajoute **92,4 N** sur l’avant par rapport au simple lâcher de Q, **1,551 m/s²** de ralentissement supplémentaire et réduit le rayon mesuré de **66,2 m à 61,6 m**, sans blocage de roue. Ces valeurs décrivent ce scénario précis, pas tous les virages ni un kart réel mesuré.

## Physique

Simulation à pas fixe de 120 Hz, châssis rigide à 3 degrés de liberté et quatre pneus indépendants. Elle inclut transfert de charge, répartition combinée des forces longitudinales et latérales, direction Ackermann à l’avant, essieu arrière non directeur et aérodynamique estimée. Elle n’inclut ni flexion du châssis, ni embrayage, ni boîte de vitesses. Les paramètres sont ludiques, pas des données homologuées de kart réel.

Le pré-filtrage clavier est réglé à **20/s**. Le pré-filtrage initial à 6/s retardait le contre-braquage ; sa correction a fait passer les six scénarios 5–10 Hz de référence de **6 têtes-à-queue à 0**, sans sortie ni contact. Une réaction extrême de 2 Hz ou un freinage A maintenu à fond peut encore faire dériver le kart.

## Réalisme visuel procédural

- **Paysage :** ciel sphérique à dégradé par couleurs de sommets, disque solaire, brume et relief lointain de 128 segments. Le ciel et le relief suivent le kart comme un décor d’horizon, avec aucun sommet de montagne à moins de 359 m de lui ; arbres et panneaux restent fixes sur le circuit.
- **Piste :** asphalte procédural **512×512** avec relief renforcé, herbe, caoutchouc et carbone texturés. Les bordures alternées ont un dessus à **0,085 m** et des flancs verticaux. Les zones de sortie tondues vont de la piste aux pneus sans modifier la physique.
- **Départ et abords :** portique rouge/noir avec **cinq feux**, rouges avant le franchissement initial puis verts ; panneaux colorés et leurs pieds sont instanciés en deux appels de dessin.
- **Arbres et ombres :** conifères à 4 étages avec 20 segments radiaux et 3 segments de hauteur, troncs à 12 segments, feuillus à 3 couronnes. Les ombres utilisent une carte **3072×3072** et un frustum de 120 m.
- **Kart et pilote :** peinture à vernis, carbone texturé, **112 meshes** avec le pilote, 8 membres articulés et casque 32×20 avec visière courbe, spoiler et entrées d’air. Le volant tourne avec la direction.
- **Roues et effets :** 18 sculptures instanciées par pneu, disques et étriers de frein, ombre de contact radiale sans double ombre projetée, marques de glisse et 18 bouffées de fumée radiales réutilisées en pool.

Ces ajouts sont procéduraux et locaux. Leur apparence réelle, leurs matériaux et leur coût GPU doivent encore être inspectés dans un navigateur sur Mac.

## Chrono et records — plus de « tour invalidé »

L’alerte **TOUR INVALIDÉ** et l’invalidation pour sortie de piste ou reset ont été supprimées. L’alerte **HORS PISTE** reste visible. Un tour peut donc enregistrer un record même après une sortie, à condition de franchir les **64 checkpoints dans l’ordre**, dans le sens avant, avec un tour complet. La protection contre le franchissement de la ligne en marche arrière et contre un faux tour obtenu par reset est conservée et testée. **Le mode Tutoriel est une exception volontaire : ses tours de démonstration ne chargent et n’enregistrent aucun record joueur.**

## Tests

Les **26 scripts** se lancent avec Node.js depuis le répertoire :

```bash
for f in test/*.js; do echo "== $f =="; node "$f" || exit 1; done
```

Les tests couvrent notamment la physique, les neuf combinaisons circuit/kart, les **18 configurations du bot tutoriel**, le menu, les deux modes de jeu et de conduite, le chrono, l’audio, le FPS, les scènes Three.js, les graphismes, les budgets et la libération des ressources. `game-control-test.js` et `driving-assist-test.js` exécutent la vraie boucle de jeu avec des réactions clavier retardées.

Le renderer WebGL est factice dans les tests de scène : ils valident géométries, matrices, événements et ressources, **pas la rasterisation, les FPS ou l’apparence réelle dans Firefox/Safari**.

## Budgets et changements de configuration

`geometry-cost-test.js` impose moins de 100 000 sommets et 300 000 indices uniques, moins de 2 millions de sommets et 10 appels pour les pneus, et moins d’un million de sommets et 10 appels pour les arbres.

Mesures actuelles sur le Nürburgring :

- **62 738 sommets uniques**, **119 442 indices**, environ **1,958 Mio** de tampons ;
- **1 722 490 sommets instanciés de pneus**, 10 appels ;
- **511 764 sommets instanciés d’arbres**, 8 appels.

Après trois changements de circuit/kart, `render-dispose-test.js` retrouve exactement **231 meshes, 123 géométries et 15 textures actives**, sans fuite dans la scène simulée. Le coût réel des ombres et le FPS GPU sur MacBook Air M2 8 Go ne sont pas mesurés.

## Démarrage, audio et FPS

Le focus est donné au canvas après DÉPART. L’audio n’est initialisé qu’une fois ; une panne audio désactive seulement le son et ne bloque ni le démarrage ni le rendu. Les erreurs JavaScript non interceptées sont affichées dans le panneau de diagnostic.

Un indicateur discret en haut à gauche affiche les images réellement rendues par seconde, avec une moyenne actualisée toutes les **500 ms**. Il affiche `— FPS` pendant la pause et réinitialise sa mesure à la reprise.

## Limites restantes

- **La météo changeante n’est pas implémentée.**
- **Le chargement limité au champ visuel n’est pas implémenté** : le circuit sélectionné est construit en entier. Les segments de bordures visibles et le culling Three.js ne constituent pas un streaming par chunks.
- Les graphismes sont nettement enrichis, mais il ne s’agit pas d’une refonte « Gran Turismo » ni d’une validation visuelle sur GPU.
- La physique reste une estimation ludique, pas une révision complète validée contre un kart réel.
- La trajectoire du tutoriel est optimisée et validée sur les 18 scénarios documentés, pas mathématiquement parfaite ni garantie dans toutes les conditions.
- Un essai visuel, clavier et de performance dans ton navigateur sur Mac reste nécessaire.
