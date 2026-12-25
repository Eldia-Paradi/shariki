// Fiches et affiches de The Movie Database. La clé reste dans data/reglages.json, sur le PC.
const API = "https://api.themoviedb.org/3/";
const AFFICHES = "https://image.tmdb.org/t/p/w342";
const ANIMATION = 16;

async function demander(cle, chemin, parametres = {}, signal) {
  const adresse = new URL(chemin, API);
  adresse.search = new URLSearchParams({ language: "fr-FR", ...parametres });
  // TMDB donne deux clés : une courte (dans l'adresse) et un jeton long (dans l'en-tête). Les deux marchent.
  const headers = {};
  if (cle.length > 40) headers.Authorization = `Bearer ${cle}`;
  else adresse.searchParams.set("api_key", cle);
  let reponse;
  try { reponse = await fetch(adresse, { headers, signal }); } catch (e) {
    if (e.name === "AbortError") throw e;
    throw new Error("TMDB ne répond pas. Vérifie ta connexion.");
  }
  if (reponse.status === 401) throw new Error("TMDB refuse ta clé. Vérifie-la dans les réglages.");
  if (!reponse.ok) throw new Error(`TMDB a répondu par une erreur (${reponse.status}). Réessaie dans un moment.`);
  return reponse.json();
}

export const verifierCle = (cle) => demander(cle, "configuration");

export async function chercher(cle, texte, signal) {
  const { results } = await demander(cle, "search/multi", { query: texte, include_adult: "false" }, signal);
  return results.filter((r) => r.media_type === "movie" || r.media_type === "tv").map((r) => ({
    type: r.media_type === "movie" ? "film" : r.genre_ids?.includes(ANIMATION) && r.origin_country?.includes("JP") ? "anime" : "serie",
    titre: r.title ?? r.name,
    annee: Number((r.release_date ?? r.first_air_date ?? "").slice(0, 4)) || null,
    affiche: r.poster_path ? AFFICHES + r.poster_path : "",
    tmdb: { media: r.media_type, id: r.id },
  }));
}

// L'affiche et, pour une série, le nombre d'épisodes par saison (hors épisodes spéciaux) et si elle est terminée
export async function details(cle, { media, id }) {
  const { poster_path: image, seasons = [], status } = await demander(cle, `${media}/${id}`);
  const fiche = image ? { affiche: AFFICHES + image } : {};
  if (media === "movie") return fiche;
  return {
    ...fiche,
    saisons: seasons.filter((s) => s.season_number > 0 && s.episode_count > 0)
      .sort((a, b) => a.season_number - b.season_number).map((s) => s.episode_count),
    finie: status === "Ended" || status === "Canceled",
  };
}
