// Titres de démonstration, à retirer d'un clic. Avec une clé TMDB, leurs affiches se remplissent toutes seules.
const titre = (media, id, champs) => ({ annee: null, affiche: "", note: null, commentaire: "", tmdb: { media, id }, demo: true, ...champs });

export const DEMO = [
  titre("tv", 1429, { type: "anime", titre: "L'Attaque des Titans", annee: 2013, statut: "termine", saison: 4, episode: 28, saisons: [25, 12, 22, 28], finie: true, note: 10, commentaire: "Commentaire de démonstration." }),
  titre("tv", 209867, { type: "anime", titre: "Frieren", annee: 2023, statut: "en_cours", saison: 1, episode: 12, saisons: [28], finie: false, note: 9 }),
  titre("movie", 129, { type: "film", titre: "Le Voyage de Chihiro", annee: 2001, statut: "termine", note: 9.5 }),
  titre("movie", 157336, { type: "film", titre: "Interstellar", annee: 2014, statut: "a_voir" }),
  titre("tv", 1396, { type: "serie", titre: "Breaking Bad", annee: 2008, statut: "en_cours", saison: 3, episode: 7, saisons: [7, 13, 13, 13, 16], finie: true }),
  titre("tv", 95396, { type: "serie", titre: "Severance", annee: 2022, statut: "a_voir", saison: 1, episode: 0, saisons: [9, 10], finie: false }),
  titre("tv", 1399, { type: "serie", titre: "Game of Thrones", annee: 2011, statut: "abandonne", saison: 5, episode: 4, saisons: [10, 10, 10, 10, 10, 10, 7, 6], finie: true, note: 6 }),
];
