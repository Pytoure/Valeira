# Valeira — l'Œil

**Un radar social façon film de science-fiction.** Tu tapes un sujet, l'Œil scanne les conversations publiques,
lit les émotions, repère les récits qui montent et prédit la suite.

Zéro clé API, zéro base de données : l'application tourne telle quelle, en local ou sur Vercel.

---

## Les trois modes

Touches `1` `2` `3` pour changer de mode, `/` pour chercher.

| Mode | Ce qu'il fait |
|---|---|
| **ORACLE** | Radar tactique (secteur = plateforme, distance = âge, taille = poids, couleur = humeur), indice de hype, spectre des 8 émotions de Plutchik, récits détectés, momentum sur 21 jours et prévision sur 5 jours. |
| **MIROIR** | Colle tes propres posts (`12.5k \| texte`) et obtiens ton score d'aura, ton archétype (Supernova, Oracle, Catalyseur, Architecte, Phénix), tes posts au-dessus de ta moyenne, tes hooks gagnants, ta carte horaire et une carte holographique à télécharger. Tout est calculé dans le navigateur. |
| **FORGE** | Écris un hook : le score (D → S) bouge à chaque lettre, avec checklist, portée estimée et 5 variantes réécrites. |

## Démarrage rapide

Prérequis : Node.js 20.9 ou plus récent.

```bash
cd valeira
npm install
npm run dev
```

Puis ouvre http://localhost:3000.

```bash
npm test           # tests du moteur (Vitest)
npm run typecheck  # vérification TypeScript
npm run build      # build de production
```

## D'où viennent les données

La route `/api/scan?q=…` interroge en parallèle **Reddit** et **Hacker News** via leurs JSON publics, sans clé.
S'il y a moins de 48 signaux réels, un simulateur déterministe complète (même requête → même résultat).

L'interface ne cache jamais la provenance : le bandeau `LIEN` affiche `LIVE`, `HYBRIDE` ou `SIMULATION`,
et chaque signal porte un badge LIVE ou SIMULÉ. TikTok, Instagram, X et YouTube sont simulés tant
qu'aucun connecteur n'est branché.

## Stack

- **Next.js 16**, **React 19**, **Tailwind CSS 4**, **framer-motion**
- Moteur d'analyse en **TypeScript pur**, sans dépendance ni LLM : déterministe et exécuté en quelques millisecondes
- Tests avec **Vitest**

## Structure du dépôt

```
valeira/                        l'application (c'est elle qu'on lance)
  src/engine/                   moteur d'analyse : sentiment, émotions, scoring, fusion RRF,
                                clustering MMR, outliers, hooks, aura, simulation, sources
  src/app/api/scan/route.ts     collecte live + repli sur la simulation
  src/components/               Œil, radar (canvas), visualisations SVG, Oracle, Miroir, Forge

AUDIT.md                        pourquoi cette architecture, et l'origine de chaque algorithme

last30days-skill/               ┐
social-listening-agent/         │ projets open source d'origine, conservés comme référence.
social-media-agentic-ai/        │ Ils ne sont pas nécessaires pour lancer Valeira.
social-media-research-skills/   ┘
```

Le détail de chaque algorithme repris (fichier d'origine → fichier Valeira) est dans [`AUDIT.md`](AUDIT.md).

## Éthique : des sujets, pas des personnes

Valeira observe des **sujets** dans des conversations **publiques**. Le Miroir n'analyse que les posts que
l'utilisateur colle lui-même, et tout reste dans son navigateur. L'application ne permet pas de suivre,
profiler ou identifier un individu. C'est un choix de conception : il garde le produit conforme au RGPD
et évite qu'il serve au harcèlement.

## Crédits

Valeira reprend et adapte des idées et algorithmes de ces projets, dont les dossiers sont inclus pour référence :

- [`last30days-skill`](last30days-skill/) de Matt Van Horn (licence MIT) : fusion RRF, clustering MMR, sources publiques sans clé
- [`social-media-research-skills`](social-media-research-skills/) de ScrapeCreators (licence MIT) : méthodes de détection d'outliers et de hooks
- [`social-listening-agent`](social-listening-agent/) (Eye Data, Bright Data × NVIDIA) : concept d'interface et pipeline
- [`social-media-agentic-ai`](social-media-agentic-ai/) : analyse de sentiment, émotions de Plutchik, score de viralité

Chaque dossier garde ses propres conditions de licence. Bright Data, NVIDIA et les autres noms cités sont
des marques de leurs propriétaires respectifs.
