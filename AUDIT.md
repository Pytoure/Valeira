# Audit Valeira — une colonne vertébrale, les meilleures briques greffées

## Ce qu'il y avait dans le dépôt

| Dépôt | Stack | Points forts | Points faibles |
|---|---|---|---|
| `social-listening-agent/eye-data` | Next.js 16, React 19, Tailwind 4, framer-motion, FastAPI + LangGraph, Neon | Interface « terminal » déjà spectaculaire, graphes d'évidence, pipeline plan → collect → analyze → synthesize | Dépend de Bright Data + NVIDIA NeMo + Neon + clés LLM : rien ne tourne sans 4 comptes payants |
| `last30days-skill` | Python (615 fichiers), CLI/skill d'agent | Le meilleur algo du lot : fusion RRF pondérée multi-sources, clustering + sélection MMR, sources publiques sans clé (Reddit, HN) | Pas d'interface, énorme, couplé aux hôtes d'agents |
| `social-media-agentic-ai` | React/Vite + Express + MongoDB + FastAPI, FAISS | Analyse NLP locale et déterministe : sentiment pondéré avec négation, 8 émotions de Plutchik, score de priorité/viralité ; validation humaine des brouillons | 3 services + Mongo à faire tourner, interface d'admin classique |
| `social-media-research-skills` | Markdown (skills) | Les méthodes : outliers vs. la moyenne du compte, découverte de tendances, extraction de hooks | Pas de code exécutable, dépend de l'API ScrapeCreators |

## Décision : la colonne vertébrale

**Eye Data (Next.js 16 + React 19 + Tailwind 4 + framer-motion)** est la base. C'est la seule stack moderne et
visuelle du lot, elle se déploie en un clic (Vercel) et son concept, un « œil » qui lit Internet, est déjà
la bonne histoire. On garde la stack et l'esprit, on jette les dépendances payantes.

Nouveau projet : [`valeira/`](valeira/). Une seule app, zéro clé API, zéro base de données pour démarrer.

## Les greffes

| Brique | Origine | Où elle vit maintenant |
|---|---|---|
| Fusion RRF pondérée (k = 60) | `last30days-skill/lib/fusion.py` | `valeira/src/engine/fusion.ts` |
| Clustering + représentants MMR (λ = 0,75) | `last30days-skill/lib/cluster.py` | `valeira/src/engine/cluster.ts` |
| Sources publiques sans clé (Reddit, Hacker News) | `last30days-skill/lib/reddit_keyless.py`, `hackernews.py` | `valeira/src/engine/sources.ts` |
| Sentiment pondéré, négation, emojis (+ français) | `social-media-agentic-ai/analysis_agent/sentiment.py` | `valeira/src/engine/sentiment.ts` |
| 8 émotions de Plutchik avec intensité | `social-media-agentic-ai/analysis_agent/emotion.py` | `valeira/src/engine/emotion.ts` |
| Viralité (vélocité, ratios partage/commentaire) | `social-media-agentic-ai/analysis_agent/priority.py` | `valeira/src/engine/scoring.ts` |
| Pertinence / fraîcheur / richesse | `eye-data/pipeline/scoring.py` | `valeira/src/engine/scoring.ts` |
| Outliers vs. la moyenne du créateur | `social-media-research-skills/outlier-post-finder` | `valeira/src/engine/outliers.ts` (z-score robuste médiane/MAD) |
| Patterns de hooks gagnants | `outlier-post-finder`, `content-repurposing` | `valeira/src/engine/hooks.ts` |
| Pipeline orchestré | `eye-data/pipeline/graph` | `valeira/src/engine/oracle.ts` (déterministe, en millisecondes, sans LLM) |

Les quatre dossiers d'origine restent en place comme référence ; rien n'a été supprimé.

## Une limite assumée : pas de surveillance de personnes

Valeira regarde des **sujets** dans des conversations **publiques**, et le Miroir n'analyse que les posts que
l'utilisateur colle lui-même (100 % dans le navigateur). L'app ne permet pas de suivre, profiler ou
identifier un individu. C'est un choix de conception, pas un oubli : ça garde le produit légal (RGPD) et
publiable sur les stores, et ça évite qu'il serve à du harcèlement.
