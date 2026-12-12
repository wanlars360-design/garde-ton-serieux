# Garde ton sérieux

Prototype web d’un jeu de salon : un joueur monte sur scène, les autres lui choisissent un gage, et la webcam détecte qui craque (sourire).

## Comment jouer

1. Ouvre le site en **HTTPS** (ou `localhost`), clique **Entre amis**, entre 2 à 4 pseudos.
2. Asseyez-vous **de gauche à droite** dans l’ordre des pseudos, visage neutre pendant la calibration (3 s).
3. Le joueur tiré au sort ne regarde pas l’écran pendant que le jury vote un gage (20 s). Puis 30 s de scène : le premier jury qui sourit 0,5 s déclenche le buzzer et donne des points au comédien.

Solo et Streameur : bientôt. Tout le traitement du visage reste **dans le navigateur**.

## Lancer en local

```bash
npm install
npm run dev
```

Puis ouvre l’URL locale (la webcam exige localhost ou HTTPS).

```bash
npm run build
npm run preview
```

## Technique

- Vite + JavaScript, MediaPipe Face Landmarker (blendshapes `mouthSmile`), WebAudio pour les buzzers.
- Aucun compte, aucun réseau entre joueurs : un seul PC, une webcam.
