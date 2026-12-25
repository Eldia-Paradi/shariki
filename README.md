# Shariki (車力) : animés, films et séries

Ma liste de ce que j'ai vu, de ce que je regarde et de ce que je veux voir.

- Quatre statuts : en cours, à voir, terminé, abandonné.
- Saison et dernier épisode vu, avec un bouton « +1 épisode » qui passe seul à la saison suivante.
- Note sur 10 et commentaire, facultatifs.
- Affiches et nombre d'épisodes remplis par TMDB, ou ajout à la main.
- « Remplir avec des exemples », sur une liste vide, pour essayer. Un bouton les retire ensuite.

## Lancer en local

```
npm start
```

Puis ouvrir http://localhost:8001. Il faut Node.js 24 ou plus récent, sans rien d'autre à installer.

Lancé seul ou depuis [paradi](https://github.com/Eldia-Paradi/paradi), le site lit le dossier `data/` de sa propre copie.

## Clé TMDB

Elle est facultative et gratuite pour un usage personnel. Crée un compte, copie le jeton d'accès en lecture (ou la clé API)
depuis [la page API de TMDB](https://www.themoviedb.org/settings/api), puis colle-le dans « Réglages ».

## Données

Tout est dans `data/`, sur ce PC. Git ignore ce dossier, sauf `exemple.json`, qui montre le format.

| Fichier | Contenu |
|---|---|
| `data/liste.json` | la liste |
| `data/liste.json.bak` | la liste avant la dernière modification |
| `data/reglages.json` | la clé TMDB |

`saisons` donne le nombre d'épisodes de chaque saison. `finie` dit si la série est terminée.
Pour sauvegarder la liste, copie `data/liste.json` ailleurs.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `index.html`, `style.css`, `app.js` | la page et son affichage |
| `liste.js` | les règles : progression, filtres, vérification du fichier |
| `tmdb.js`, `demo.js` | les fiches de TMDB, les exemples |
| `stockage.js` | envoie les données au serveur local |
| `donnees.mjs` | les enregistre dans `data/` ; même fichier dans `paradi` |
| `server.mjs` | le serveur local |
| `test/` | tests des règles, du serveur et de la page dans Chrome |

## Tests

`npm install` une seule fois, puis `npm test`. Il faut Google Chrome. Les tests utilisent un dossier temporaire et un faux TMDB :
ils ne touchent jamais à `data/`. Le détail de la couverture est dans `coverage/index.html`.

## Travailler sur le projet

Branches, PR et review : voir les [règles de travail](https://github.com/Eldia-Paradi/paradi/blob/main/CONTRIBUTING.md), communes à tous les sites.

## Crédits

This product uses the TMDB API but is not endorsed or certified by TMDB. Logo : Simple Icons (CC0).
