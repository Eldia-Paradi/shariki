// Les règles de la liste, sans affichage : statuts, progression, filtres.
export const STATUTS = { en_cours: "En cours", a_voir: "À voir", termine: "Terminé", abandonne: "Abandonné" };
export const TYPES = { anime: "Animé", film: "Film", serie: "Série" };

export const aDesEpisodes = (titre) => titre.type !== "film";

// `saisons` contient le nombre d'épisodes de chaque saison ([12, 24]) quand il est connu.
function fini({ saisons, saison, episode }) {
  return !!saisons?.length && saison === saisons.length && episode >= saisons.at(-1);
}
export const estAJour = (titre) => aDesEpisodes(titre) && fini(titre);

// Un épisode de plus. Rend le titre inchangé quand le dernier épisode connu est déjà vu.
export function plusUn(titre) {
  if (!aDesEpisodes(titre)) return { ...titre, statut: "termine" };
  let { saison, episode } = titre;
  const total = titre.saisons?.[saison - 1];
  if (episode === total) {
    if (saison >= titre.saisons.length) return titre;
    saison += 1;
    episode = 1;
  } else episode += 1;
  const suite = { ...titre, saison, episode, statut: "en_cours" };
  if (suite.finie && fini(suite)) suite.statut = "termine";
  return suite;
}

// Marquer « terminé » amène au dernier épisode connu.
export function terminer(titre) {
  const suite = { ...titre, statut: "termine" };
  if (aDesEpisodes(titre) && titre.saisons?.length) {
    suite.saison = titre.saisons.length;
    suite.episode = titre.saisons.at(-1);
  }
  return suite;
}

export function progression(titre) {
  if (!aDesEpisodes(titre)) return { texte: "", part: null };
  const { saison, episode, saisons } = titre;
  const total = saisons?.[saison - 1];
  const texte = `S${saison} É${episode}${total ? ` / ${total}` : ""}`;
  if (!saisons?.length) return { texte, part: null };
  const vus = saisons.slice(0, saison - 1).reduce((a, b) => a + b, 0) + episode;
  return { texte, part: Math.min(1, vus / saisons.reduce((a, b) => a + b, 0)) };
}

const simplifier = (texte) => texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function filtrer(titres, { statut = "", type = "", texte = "" }) {
  const cherche = simplifier(texte.trim());
  return titres
    .filter((t) => (!statut || t.statut === statut) && (!type || t.type === type) && simplifier(t.titre).includes(cherche))
    .sort((a, b) => b.modifie.localeCompare(a.modifie));
}

// Refuse un fichier abîmé plutôt que de l'afficher vide, puis de l'écraser.
export function verifier(contenu) {
  const valide = contenu?.version === 1 && Array.isArray(contenu.titres) && contenu.titres.every((t) =>
    t && typeof t.id === "string" && typeof t.titre === "string" && typeof t.modifie === "string" &&
    Object.hasOwn(STATUTS, t.statut) && Object.hasOwn(TYPES, t.type) &&
    (t.type === "film" || (Number.isInteger(t.saison) && Number.isInteger(t.episode))));
  if (!valide) throw new Error("format inattendu");
  return contenu.titres;
}
