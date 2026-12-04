# VALEIRA — l'Œil

Un radar social façon film de science-fiction. Tu tapes un sujet, l'Œil scanne les conversations publiques,
lit les émotions, trouve les récits qui montent et prédit la suite.

Trois modes (touches `1` `2` `3`, `/` pour chercher) :

- **ORACLE** : radar tactique (secteur = plateforme, distance = âge, taille = poids, couleur = humeur),
  indice de hype, spectre des 8 émotions, récits détectés, momentum sur 21 jours + prévision sur 5 jours, prophétie.
- **MIROIR** : colle tes posts (`12.5k | texte`), obtiens ton score d'aura, ton archétype
  (Supernova, Oracle, Catalyseur, Architecte, Phénix), tes posts ×N au-dessus de ta moyenne, tes hooks gagnants,
  ta carte horaire, et une carte holographique à télécharger en format story.
- **FORGE** : écris un hook, le score (D → S) bouge à chaque lettre, avec checklist, portée estimée et
  5 variantes réécrites.

## Lancer

```bash
cd valeira
npm install
npm run dev
```

Puis ouvre http://localhost:3000.

```bash
npm test          # moteur : 11 tests
npm run typecheck
npm run build
```

## Données

`/api/scan?q=…` interroge en parallèle Reddit et Hacker News (JSON publics, sans clé, timeout 4,5 s).
S'il y a moins de 48 signaux réels, un simulateur déterministe complète (même requête → même univers).
Le bandeau `LIEN` indique toujours `LIVE`, `HYBRIDE` ou `SIMULATION`, et chaque signal porte un badge LIVE ou SIMULÉ.
TikTok, Instagram, X et YouTube sont simulés tant qu'aucun connecteur n'est branché.

## Architecture

```
src/engine/   moteur pur TypeScript (aucune dépendance) — voir ../AUDIT.md pour l'origine de chaque algo
  sentiment · emotion · scoring · fusion (RRF) · cluster (MMR) · outliers · hooks · aura · simulate · sources · oracle
src/app/api/scan/route.ts   collecte live + repli simulation
src/components/              Eye, Radar (canvas), viz (SVG), Oracle, Mirror, Forge, Valeira (HUD)
```
