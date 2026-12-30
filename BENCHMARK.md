# Benchmark — Kart Trainer

Mesures effectuées le 30 décembre 2026 avec Node 22.24.0 dans le sandbox Linux.
Le rendu utilise un canvas factice instrumenté : le JavaScript, les projections et les dessins sont mesurés, **pas la rasterisation GPU/CPU d’un vrai navigateur**.

## Protocole final

- 3 exécutions séquentielles, sans autre tâche en parallèle ; médiane rapportée.
- Physique : 72 000 pas, soit 600 secondes simulées à 120 Hz.
- Rendu : 7 200 images à 60 fps, en 1440 × 900 CSS avec `devicePixelRatio = 2`, soit 2880 × 1800 pixels de backing store.
- Endurance complémentaire : 600 images avec tête-à-queue forcés.

## Résultats médians finaux

| Mesure | Résultat |
|---|---:|
| Physique, moyenne | **0,000975 ms/pas** |
| Physique, 99e percentile | **0,002258 ms/pas** |
| Physique par image à 60 fps | **0,00195 ms** |
| Rendu JavaScript, moyenne | **1,0075 ms/image** |
| Rendu JavaScript, 95e percentile | **1,3411 ms/image** |
| Rendu JavaScript, 99e percentile | **1,7173 ms/image** |
| Rendu JavaScript, maximum médian | **8,3416 ms/image** |
| Tête-à-queue, rendu moyen | **1,0903 ms/image** |
| Projections | **2 174/image** |
| Quadrilatères tentés | **940/image** |
| Segments continus de murs de pneus | **313/image** |
| Découpages près caméra | **45,6/image** |
| Remplissages Canvas | **987/image** |
| Remplissage approximatif | **10,51 Mpixels/image**, surdessin ×2,03 |
| Buffer Canvas, un buffer | **19,8 Mio** |
| Heap Node après GC | **6,45 Mio**, indicatif |

Les maximums de rendu sur les trois runs étaient 5,14 ms, 12,90 ms et 8,34 ms. Ces pics isolés incluent le canvas factice et le ramasse-miettes de Node ; ils ne constituent pas une mesure de FPS sur Mac.

La moyenne physique + rendu JavaScript représente environ **1,01 ms sur les 16,67 ms** d’une image à 60 fps, hors rasterisation, audio, composition du navigateur et système.

## Comparaison avec la version auditée

La colonne « avant » vient d’un run unique de la version précédente ; la comparaison est donc indicative.

| Mesure | Avant | Final médian | Évolution |
|---|---:|---:|---:|
| Physique moyenne | 0,001575 ms/pas | 0,000975 ms/pas | **−38 %** |
| Physique 99e percentile | 0,006301 ms/pas | 0,002258 ms/pas | **−64 %** |
| Rendu moyen | 0,9239 ms/image | 1,0075 ms/image | +9 % |
| Rendu 95e percentile | 1,2950 ms/image | 1,3411 ms/image | +4 % |
| Rendu 99e percentile | 1,5728 ms/image | 1,7173 ms/image | +9 % |

Le rendu final dessine davantage de chose : murs de pneus continus alignés sur les collisions et vrai découpage près caméra. Les projections passent de 1 487 à 2 174 par image. La mise en cache trigonométrique, la suppression des projections dupliquées et la réutilisation des objets limitent cette augmentation.

## Endurance et validité

- 7 tours accomplis par le robot pendant les 600 secondes simulées.
- Aucune valeur non finie dans les trois runs, y compris pendant les tête-à-queue forcés.
- Position toujours bornée par la face interne des murs à 6 m.
- Charge totale des essieux constante, à 4,6 × 10⁻¹³ N près.
- Adhérence latérale maximale mesurée à plein braquage : **1,41 g**, contre 4,49 g avant correction.
- Le robot sommaire reste hors piste environ 26 % du temps : cela ne valide pas une trajectoire idéale ni les sensations d’un vrai pilote.

## Reproduire

```bash
node --expose-gc test/benchmark.js
```

Pour retrouver la méthode des chiffres ci-dessus, exécuter cette commande trois fois séquentiellement et prendre la médiane de chaque métrique.

## Limite importante

Ce benchmark ne garantit pas 60 fps sur un MacBook Air M4. Il montre que le JavaScript du jeu est léger et que la physique est négligeable dans le budget image. Un essai dans Safari ou Chrome sur le Mac reste nécessaire pour mesurer la rasterisation Canvas, la composition et les FPS réels.
