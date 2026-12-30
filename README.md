# Kart Trainer — Circuit du Val Clair

Jeu de kart pour navigateur, sans installation, sans dépendance et sans build.
Un kart générique, un circuit inventé, de l’herbe, des murs de pneus continus et du grand soleil.

## Lancer le jeu sur Mac

1. Télécharger le ZIP du dépôt avec **Code → Download ZIP** sur GitHub.
2. Double-cliquer le ZIP pour le décompresser.
3. Ouvrir `index.html` avec Safari, Chrome, Edge ou Firefox.

Aucune commande et aucun logiciel de développement ne sont nécessaires. Le jeu fonctionne ensuite hors ligne.
Le son moteur démarre après la première touche pressée, comme l’exigent les navigateurs.

## Commandes

| Touche | Action |
|---|---|
| ← → | Direction |
| Q | Accélérer |
| A | Freiner |
| Z | Reculer, uniquement véhicule immobile |
| R | Réinitialiser le kart sur la piste ; invalide le tour en cours |
| M | Couper / remettre le son |
| P ou Échap | Pause, avec silence du moteur |

Pas de boîte de vitesses ni d’embrayage simulés, comme demandé pour cette version.

## Circuit et chrono

- « Circuit du Val Clair » : 723 m, largeur 8 m, piste plate et sans croisement.
- Ligne droite principale, enchaînement rapide, balayage, esses et épingle de rayon minimal 10,4 m.
- Deux mètres d’herbe avant les murs de pneus, alignés sur la collision physique.
- Le kart est placé 8 m avant la ligne. Le chrono démarre au premier franchissement.
- L’alerte de sortie retentit dès qu’une roue quitte la piste ; le tour n’est invalidé que lorsque **les quatre roues** sont dehors.
- Seul un tour complet et valide peut enregistrer un record, sauvegardé localement dans le navigateur.

## Physique quatre roues

Châssis rigide à 3 degrés de liberté, à pas fixe 120 Hz. **Pas de flexion du châssis**, comme demandé.
Aucune trajectoire idéale n’est calculée.

### Pneus indépendants

- Une position, une vitesse, un angle de dérive et des forces propres à chacune des quatre roues.
- Direction Ackermann : la roue avant intérieure braque davantage que l’extérieure.
- Forces longitudinales et latérales combinées dans une ellipse de friction propre à chaque pneu.
- Sensibilité à la charge verticale avec exposant 0,90 : doubler la charge ne double pas l’adhérence.
- Adhérence et résistance au roulement calculées séparément sur asphalte ou herbe pour chaque roue.
- Saturation des forces et perte d’adhérence calculée pour chaque roue.

### Balance des masses

- Position du centre de gravité, voies avant/arrière et répartition gauche/droite paramétrables.
- Transferts longitudinaux à l’accélération et au freinage.
- Transferts latéraux gauche/droite dans les virages, avec répartition avant/arrière du roulis.
- Charge minimale de 20 N par roue et redistribution lors du délestage d’une roue intérieure.
- **La somme des quatre charges reste constante**, y compris pendant les tête-à-queue et les délestages extrêmes.

### Aérodynamique de kart de loisir

- Traînée appliquée à tout le vecteur vitesse, pas seulement à la vitesse longitudinale.
- Léger appui positif paramétrable : `downforceArea = 0,10 m²`, soit environ **55 N à 30 m/s**.
- Répartition de l’appui à 45 % sur l’avant et 55 % sur l’arrière.
- Centre de pression paramétré pour produire un moment de lacet stabilisateur et un moment de roulis.
- Forces aérodynamiques appliquées au châssis, séparément des forces des pneus.
- Un coefficient négatif peut représenter de la portance au lieu d’un appui.

Ces coefficients sont des **estimations jouables pour un kart de loisir**, pas des mesures CFD ou des données constructeur.

### Moteur et commandes

- Moteur 2 temps avec courbe de couple, rupteur et transmission directe.
- Force motrice et freinage réparties entre les roues selon leurs charges.
- Résistance au roulement proportionnelle à la charge de chaque roue.
- Aide clavier : braquage maximal réduit avec la vitesse pour rester proche de la limite d’adhérence.
- Frein moteur léger de **5 N·m** dès le lâcher de Q, soit environ **174 N** de retenue totale à l’arrière dans les conditions nominales. Il est inactif tant que Q reste enfoncé et modulé à très basse vitesse.

Mesures de la suite de tests : 0–60 km/h en 6,75 s, vitesse maximale 117,1 km/h,
freinage maximal 12,9 m/s² et adhérence latérale maximale 1,45 g lors des tests à plein braquage.

### Lâcher d’accélérateur et transfert avant

Le ralentissement naturel au lâcher, auquel s’ajoute le frein moteur, transfère une partie de la charge vers l’avant. Les tests comparatifs avec et sans frein moteur mesurent :

- **+50,1 N** sur le train avant dès les deux premiers pas de simulation ;
- **+47,8 N** après 0,5 s en ligne droite et **+48,1 N** dans le cas de virage testé ;
- **0,406 m/s** de perte de vitesse supplémentaire après 0,5 s.

Ce transfert peut aider le train avant à diriger si ses pneus ont encore de l’adhérence disponible. **Il ne garantit pas un virage plus serré** : lorsque les pneus sont saturés, ou selon la vitesse et le braquage, le rayon peut peu changer ou augmenter. Aucune assistance artificielle de direction n’a été ajoutée.

### Limites restantes

- Pas de flexion du châssis, par choix.
- Pas de température, pression, usure ou relaxation des pneus.
- Pas de télémétrie ni de comparaison avec un kart réel.
- Collision des murs encore calculée au centre du kart, pas contact individuel de chaque roue.
- Les coefficients aéro et pneus restent à affiner avec des mesures et des pilotes réels.

## Optimisations et budget Mac

- Segments de circuit et projections précalculés.
- Recherche de position sans allocations intermédiaires.
- Trigonométrie de caméra mise en cache et objets de rendu réutilisés.
- Projections de murs mutualisées et mises à jour audio à 60 Hz.

Sur le benchmark Node du sandbox, la nouvelle physique quatre roues coûte en médiane **0,00421 ms/pas**, soit **0,00843 ms par image à 60 fps** et environ **0,05 % d’un cœur**. Le rendu JavaScript reste à **0,994 ms/image**. Ces mesures ne remplacent pas un essai sur le MacBook Air M4.

Les résultats détaillés sont dans [BENCHMARK.md](BENCHMARK.md).

## Structure

```
index.html          page du jeu
css/style.css       style plein écran inchangé
js/track.js         circuit et recherche de position
js/physics.js       châssis rigide, quatre pneus, charges et aéro
js/render.js        rendu perspective inchangé
js/input.js         clavier AZERTY
js/sound.js         moteur synthétisé avec WebAudio
js/game.js          boucle de jeu, pause et chrono
test/               tests et benchmark Node
```

## Tests

```bash
node test/track-test.js     # géométrie et alignement des murs
node test/sim-test.js       # quatre pneus, charges, aéro, freinage, dérive et tours
node test/render-smoke.js   # 12 000 images, tête-à-queue, découpage et HUD
node test/game-test.js      # clavier, chrono, quatre roues dehors, pause et audio
node --expose-gc test/benchmark.js
```

Les tests utilisent Node et un canvas simulé. Un essai visuel et une mesure de FPS dans un vrai
navigateur sur Mac restent nécessaires.

## Suite prévue

- support d’un volant avec l’API Gamepad ;
- télémétrie des quatre pneus et fantôme du meilleur tour ;
- température et relaxation des pneus ;
- affinage des coefficients avec des mesures et des pilotes réels.
