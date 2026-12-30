# Kart Trainer — Circuit du Val Clair

Jeu de kart d’entraînement pour navigateur, sans installation, sans dépendance et sans build.
Un kart générique, un circuit inventé, de l’herbe, des murs de pneus continus et du grand soleil.

## Lancer le jeu sur Mac

1. Télécharger le ZIP du dépôt avec le bouton vert **Code → Download ZIP** sur GitHub.
2. Double-cliquer le ZIP pour le décompresser.
3. Ouvrir `index.html` avec Safari, Chrome, Edge ou Firefox.

Aucune commande et aucun logiciel de développement ne sont nécessaires.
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

- « Circuit du Val Clair » : 723 m, largeur 8 m, sans croisement.
- Ligne droite principale, enchaînement rapide, balayage, esses et épingle serrée de rayon minimal 10,4 m.
- Deux mètres d’herbe avant les murs de pneus ; leur face interne est exactement alignée sur la collision physique.
- Le kart est placé 8 m avant la ligne. Le chrono démarre au premier franchissement.
- Seul un tour complet et valide peut enregistrer un record, sauvegardé localement dans le navigateur.
- Une sortie de piste ou une réinitialisation invalide le tour en cours.

## Physique

Modèle « bicycle » à 3 degrés de liberté, à pas fixe 120 Hz :

- forces latérales type Pacejka simplifiée avec ellipse de friction ;
- transferts de charge longitudinaux utilisant l’accélération inertielle ;
- somme des charges des deux essieux toujours égale au poids du kart, même en tête-à-queue ;
- répartition du freinage selon les charges dynamiques, plafonnée à l’adhérence ;
- force motrice arrière plafonnée par l’adhérence pour modéliser le patinage ;
- léger sous-virage de base pour un kart stable et rattrapable ;
- herbe glissante et fortement ralentissante ;
- collisions avec rebond et pertes contre les murs ;
- moteur 2 temps avec courbe de couple, rupteur et transmission directe ;
- aide clavier : braquage maximal réduit avec la vitesse pour rester proche de la limite d’adhérence.

Mesures de la suite de tests : 0–60 km/h en 6,75 s, vitesse maximale 117,1 km/h,
freinage maximal 12,9 m/s² et adhérence latérale maximale 1,41 g lors des tests à plein braquage.

Ce reste un modèle simplifié : pas de suspension, de transfert latéral roue par roue,
de relaxation des pneus ni de température. Les réglages devront être affinés avec de vrais pilotes.

## Optimisations

- segments de circuit et projections précalculés ;
- recherche de position sur la piste sans allocations intermédiaires ;
- trigonométrie de caméra mise en cache ;
- objets de rendu réutilisés entre les images ;
- projections de murs mutualisées entre segments ;
- mises à jour audio ramenées de 120 à 60 par seconde.

Les résultats détaillés et leurs limites sont dans [BENCHMARK.md](BENCHMARK.md).

## Structure

```
index.html          page du jeu
css/style.css       style plein écran
js/track.js         circuit et recherche de position
js/physics.js       physique du kart
js/render.js        rendu perspective, murs, kart et HUD
js/input.js         clavier AZERTY
js/sound.js         moteur synthétisé avec WebAudio
js/game.js          boucle de jeu, pause et chrono
test/               tests et benchmark Node
```

## Tests

```bash
node test/track-test.js     # géométrie, rayons, dégagements et alignement des murs
node test/sim-test.js       # physique, tête-à-queue, herbe, murs, marche arrière et tours
node test/render-smoke.js   # 12 000 images, tête-à-queue, découpage et HUD
node test/game-test.js      # clavier, chrono, records, pause, reset et gain audio
node --expose-gc test/benchmark.js
```

Les tests utilisent Node et un canvas simulé. Un essai visuel et une mesure de FPS dans un vrai
navigateur sur Mac restent nécessaires avant de considérer la validation terminée.

## Suite prévue

- autres circuits ;
- support d’un volant avec l’API Gamepad ;
- télémétrie et fantôme du meilleur tour ;
- affinage de la physique avec les retours de pilotage.
