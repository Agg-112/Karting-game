# Benchmark — Kart Trainer quatre roues

Mesures effectuées le 30 décembre 2026 avec Node 22.24.0 dans le sandbox Linux.
Le profil visé est un MacBook Air M4 avec 16 Go de RAM, mais **aucun benchmark n’a été exécuté sur ce Mac**.
Le rendu utilise un canvas factice instrumenté : le JavaScript et les dessins sont mesurés, pas la rasterisation réelle du navigateur.

## Protocole

- 3 exécutions séquentielles, sans autre tâche en parallèle ; médiane rapportée.
- Physique : 72 000 pas, soit 600 secondes simulées à 120 Hz.
- Quatre positions de roue projetées sur la piste à chaque pas pour déterminer leur surface.
- Rendu : 7 200 images à 60 fps, en 1440 × 900 CSS avec `devicePixelRatio = 2`.
- Endurance complémentaire : 600 images avec tête-à-queue forcés.

## Résultats médians — version quatre roues

| Mesure | Résultat |
|---|---:|
| Physique, moyenne | **0,004213 ms/pas** |
| Physique, 95e percentile | **0,006510 ms/pas** |
| Physique, 99e percentile | **0,008214 ms/pas** |
| Physique par image à 60 fps | **0,008425 ms** |
| Part d’un cœur pour la physique | **0,0506 %** |
| Rendu JavaScript, moyenne | **0,9940 ms/image** |
| Rendu JavaScript, 95e percentile | **1,3425 ms/image** |
| Rendu JavaScript, 99e percentile | **2,2047 ms/image** |
| Rendu JavaScript, maximum médian | **7,4531 ms/image** |
| Tête-à-queue, rendu moyen | **1,1265 ms/image** |
| Projections | **2 174/image** |
| Quadrilatères tentés | **934/image** |
| Segments continus de murs | **311/image** |
| Remplissages Canvas | **979/image** |
| Remplissage approximatif | **10,57 Mpixels/image**, surdessin ×2,04 |
| Buffer Canvas, un buffer | **19,8 Mio** |
| Heap Node après GC | **6,39 Mio**, indicatif |

Les maximums de rendu sur les trois runs étaient 5,17 ms, 11,70 ms et 7,45 ms. Ces pics isolés incluent le canvas factice et le ramasse-miettes de Node ; ils ne représentent pas des FPS mesurés sur Mac.

La moyenne physique + rendu JavaScript représente environ **1,00 ms sur les 16,67 ms** d’une image à 60 fps, hors rasterisation, audio, composition du navigateur et système.

## Coût du passage aux quatre roues

| Mesure | Version précédente | Version quatre roues |
|---|---:|---:|
| Physique moyenne | 0,000975 ms/pas | 0,004213 ms/pas |
| Physique 99e percentile | 0,002258 ms/pas | 0,008214 ms/pas |
| Physique par image à 60 fps | 0,00195 ms | 0,008425 ms |
| Rendu moyen | 1,0075 ms/image | 0,9940 ms/image |
| Rendu 95e percentile | 1,3411 ms/image | 1,3425 ms/image |

Le surcoût de la physique vient des quatre pneus, des transferts par coin et des quatre recherches de surface. Il reste très inférieur au budget image. Les graphismes n’ont pas été modifiés.

## Aérodynamique mesurée dans les tests

À 30 m/s en ligne droite :

- traînée : **303,2 N** ;
- appui positif : **55,1 N**, ajouté aux quatre charges ;
- capacité des pneus augmentée par cet appui, avec leur sensibilité non linéaire à la charge.

Avec une vitesse latérale de 5 m/s à 20 m/s longitudinaux :

- force latérale aéro opposée à la dérive ;
- moment de lacet stabilisateur mesuré : **8,68 N·m**.

Les coefficients sont des estimations pour un kart de loisir, pas des résultats CFD.

## Frein moteur au lâcher — mesures A/B

Le réglage conservé est le frein moteur immédiat de **5 N·m**. Les mesures comparent deux simulations identiques, avec `engineBrake = 0` puis avec la valeur par défaut de `5 N·m`, à 20 m/s initiaux.

| Mesure | Résultat avec le frein moteur de 5 N·m |
|---|---:|
| Charge avant supplémentaire après deux pas à 120 Hz | **+50,1 N** |
| Charge avant supplémentaire après 0,5 s en ligne droite | **+47,8 N** |
| Charge avant supplémentaire après 0,5 s dans le virage testé | **+48,1 N** |
| Perte de vitesse supplémentaire après 0,5 s en ligne droite | **0,406 m/s** |
| Accélération longitudinale supplémentaire au premier pas | **−0,827 m/s²** |

Dans le cas de virage testé, le rayon passe d’environ **71,2 m à 68,1 m sans frein moteur**, contre **71,2 m à 68,0 m avec**. Le lâcher naturel et le ralentissement produisent donc l’essentiel du changement dans cet exemple. Ces mesures ne démontrent pas une réduction générale du rayon : le résultat dépend de la vitesse, du braquage et de l’adhérence restante des pneus.

Une version progressive à 8 N·m a été écartée après les essais : elle dégradait le comportement du pilote automatique sans amélioration démontrée du rayon. Le réglage de 5 N·m reste une estimation jouable, pas une mesure d’un kart réel.

## Endurance et validité

- 6 tours accomplis par le robot pendant les 600 secondes simulées.
- Aucune valeur non finie dans les trois runs, y compris pendant les tête-à-queue forcés.
- Position toujours bornée par les murs à 6 m.
- Charge totale des quatre roues conservée pendant les transferts et délestages extrêmes.
- Adhérence latérale maximale mesurée à plein braquage : **1,45 g**.
- Transferts avant/arrière et gauche/droite vérifiés dans les deux sens.
- Roue intérieure délestée à la charge minimale de 20 N sans charge négative.
- Surfaces asphalte/herbe vérifiées indépendamment pour chaque roue.
- Alerte dès une roue dehors ; invalidation du tour seulement avec les quatre roues dehors.

Le robot reste sommaire et passe environ 42 % des 600 secondes avec les quatre roues dehors. Ce chiffre mesure les limites du pilote automatique, pas une validation de la physique ou des sensations d’un pilote réel.

## Reproduire

```bash
node --expose-gc test/benchmark.js
```

Exécuter cette commande trois fois séquentiellement et prendre la médiane de chaque métrique pour retrouver le protocole du présent document.

## Limite importante

Ce benchmark ne garantit pas 60 fps sur un MacBook Air M4. Il montre que l’ensemble physique quatre roues + rendu JavaScript reste léger dans le budget image. Un essai dans Safari ou Chrome sur le Mac reste nécessaire pour mesurer la rasterisation Canvas, la composition et les FPS réels.
