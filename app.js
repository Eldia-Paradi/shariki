import { DEMO } from "./demo.js";
import { STATUTS, TYPES, aDesEpisodes, estAJour, filtrer, plusUn, progression, terminer, verifier } from "./liste.js";
import { Conflit, Fichier } from "./stockage.js";
import { chercher, details, verifierCle } from "./tmdb.js";

const $ = (id) => document.getElementById(id);
const fichierListe = new Fichier("liste");
const fichierReglages = new Fichier("reglages");
let titres = [];
let cle = "";
let statut = "en_cours";
let pret = false; // tant que la liste n'est pas lue, on n'enregistre rien

function element(nom, proprietes = {}, ...enfants) {
  const e = Object.assign(document.createElement(nom), proprietes);
  e.append(...enfants);
  return e;
}

/* ---------- Messages ---------- */
let minuteur;
function dire(texte, annuler) {
  $("message").querySelector("span").textContent = texte;
  const bouton = $("message").querySelector("button");
  bouton.hidden = !annuler;
  bouton.onclick = () => { $("message").hidden = true; annuler(); };
  $("message").hidden = false;
  clearTimeout(minuteur);
  minuteur = setTimeout(() => { $("message").hidden = true; }, annuler ? 8000 : 4000);
}
function alerter(texte, reessayer) {
  $("alerte").querySelector("span").textContent = texte;
  $("alerte").querySelector("button").onclick = reessayer;
  $("alerte").hidden = false;
}

/* ---------- Liste ---------- */
async function charger() {
  try {
    const contenu = await fichierListe.charger();
    titres = contenu ? verifier(contenu) : [];
  } catch (e) {
    pret = false;
    $("ouvrir-ajout").disabled = true;
    return alerter(`Impossible de lire ta liste (${e.message}). Rien n'a été modifié. La version précédente est dans data/liste.json.bak.`, charger);
  }
  pret = true;
  $("alerte").hidden = true;
  $("ouvrir-ajout").disabled = false;
  if (!titres.some((t) => t.statut === statut)) statut = "";
  afficher();
}

async function enregistrer() {
  try {
    await fichierListe.enregistrer({ version: 1, titres });
    $("alerte").hidden = true;
  } catch (e) {
    if (e instanceof Conflit) {
      await charger();
      dire("Ta liste a changé dans un autre onglet. Je l'ai rechargée : refais ta dernière modification.");
    } else alerter("Ta dernière modification n'est pas enregistrée. Vérifie que le serveur local tourne.", enregistrer);
  }
}

// Remplace ou ajoute un titre ; `null` le supprime
function changer(id, titre) {
  if (!pret) return;
  titres = titres.filter((t) => t.id !== id);
  if (titre) titres.push({ ...titre, id, modifie: new Date().toISOString() });
  afficher();
  return enregistrer();
}

async function avancer(id) {
  let titre = titres.find((t) => t.id === id);
  if (estAJour(titre) && cle && titre.tmdb) {
    // De nouveaux épisodes sont peut-être sortis
    try {
      const { saisons, finie } = await details(cle, titre.tmdb);
      titre = titres.find((t) => t.id === id);
      if (!titre) return;
      titre = { ...titre, saisons, finie };
    } catch (e) { return dire(e.message); }
  }
  const suite = plusUn(titre);
  if (suite === titre) return dire("Tu as vu tous les épisodes connus.");
  if (suite.statut === "termine") dire(`${suite.titre} : terminé !`);
  await changer(id, suite);
}

function affiche(titre) {
  const repli = () => element("span", { className: "sans-affiche", textContent: titre.titre });
  if (!titre.affiche) return repli();
  const image = element("img", { src: titre.affiche, alt: "", loading: "lazy" });
  image.addEventListener("error", () => image.replaceWith(repli()));
  return image;
}

function carte(titre) {
  const { texte, part } = progression(titre);
  const ouvrir = element("button", { type: "button", className: "affiche" }, affiche(titre));
  ouvrir.setAttribute("aria-label", `Modifier ${titre.titre}`);
  ouvrir.addEventListener("click", () => ouvrirFiche(titre));
  if (titre.note != null) ouvrir.append(element("b", { className: "note", textContent: titre.note.toLocaleString("fr") }));

  const infos = [TYPES[titre.type], titre.annee, !statut && STATUTS[titre.statut]].filter(Boolean).join(" · ");
  const bloc = element("article", { className: "carte" }, ouvrir,
    element("h2", { textContent: titre.titre }), element("p", { textContent: infos }));
  if (part != null) bloc.append(element("progress", { value: part, ariaLabel: `Progression de ${titre.titre}` }));

  const actif = titre.statut === "en_cours" || titre.statut === "a_voir";
  if (texte || actif) {
    const pied = element("div", { className: "suivi" }, element("span", { textContent: texte }));
    if (actif) {
      const bouton = element("button", { type: "button", textContent: aDesEpisodes(titre) ? "+1 épisode" : "Vu" });
      bouton.addEventListener("click", async () => {
        bouton.disabled = true;
        await avancer(titre.id);
        bouton.disabled = false;
      });
      pied.append(bouton);
    }
    bloc.append(pied);
  }
  return bloc;
}

function afficher() {
  const type = $("filtre-type").value;
  const texte = $("filtre-texte").value;
  $("statuts").replaceChildren(...Object.entries({ ...STATUTS, "": "Tout" }).map(([code, nom]) => {
    const bouton = element("button", { type: "button" }, nom,
      element("span", { textContent: filtrer(titres, { statut: code, type, texte }).length }));
    bouton.dataset.statut = code;
    bouton.setAttribute("aria-pressed", code === statut);
    bouton.addEventListener("click", () => { statut = code; afficher(); $("statuts").querySelector(`[data-statut="${code}"]`).focus(); });
    return bouton;
  }));
  const visibles = filtrer(titres, { statut, type, texte });
  $("grille").replaceChildren(...visibles.map(carte));
  $("demo").hidden = !titres.some((t) => t.demo);
  $("ajouter-demo").hidden = titres.length > 0 || !pret;
  $("vide").hidden = visibles.length > 0;
  $("vide").textContent = titres.length ? "Aucun titre ici." : "Ta liste est vide. Ajoute ton premier animé, film ou série.";
}

/* ---------- Démonstration ---------- */
$("ajouter-demo").addEventListener("click", async () => {
  $("ajouter-demo").disabled = true;
  // Sans clé ou sans connexion, les exemples s'affichent sans image
  const fiches = await Promise.all(DEMO.map((t) => (cle ? details(cle, t.tmdb).catch(() => ({})) : {})));
  const modifie = new Date().toISOString();
  titres = [...titres, ...DEMO.map((t, i) => ({ ...t, affiche: fiches[i].affiche ?? "", id: crypto.randomUUID(), modifie }))];
  $("ajouter-demo").disabled = false;
  statut = "";
  afficher();
  enregistrer();
});
$("retirer-demo").addEventListener("click", () => {
  const exemples = titres.filter((t) => t.demo);
  titres = titres.filter((t) => !t.demo);
  afficher();
  enregistrer();
  dire("Les exemples sont retirés.", () => { titres = [...titres, ...exemples]; afficher(); enregistrer(); });
});

/* ---------- Fiche ---------- */
const formulaire = $("fiche").querySelector("form");
const champs = formulaire.elements;
for (const [nom, choix] of [["type", TYPES], ["statut", STATUTS]]) {
  champs[nom].append(...Object.entries(choix).map(([value, textContent]) => element("option", { value, textContent })));
}
let edite = null;

function ouvrirFiche(titre) {
  edite = { type: "anime", statut: "a_voir", titre: "", saison: 1, episode: 0, ...titre };
  $("fiche-titre").textContent = edite.id ? "Modifier" : "Ajouter";
  $("supprimer").hidden = !edite.id;
  for (const nom of ["titre", "type", "statut", "annee", "saison", "episode", "note", "commentaire", "affiche"]) champs[nom].value = edite[nom] ?? "";
  selonType();
  $("fiche").showModal();
}
function selonType() {
  $("champs-episodes").hidden = champs.type.value === "film";
  $("champs-episodes").querySelectorAll("input").forEach((i) => { i.disabled = champs.type.value === "film"; });
}
champs.type.addEventListener("change", selonType);

formulaire.addEventListener("submit", () => {
  const nombre = (nom) => (champs[nom].value === "" ? null : Number(champs[nom].value));
  let titre = {
    ...edite,
    titre: champs.titre.value.trim() || "Sans titre", type: champs.type.value, statut: champs.statut.value,
    annee: nombre("annee"), note: nombre("note"),
    commentaire: champs.commentaire.value.trim(), affiche: champs.affiche.value.trim(),
  };
  if (aDesEpisodes(titre)) Object.assign(titre, { saison: nombre("saison"), episode: nombre("episode") });
  else for (const nom of ["saison", "episode", "saisons", "finie"]) delete titre[nom];
  if (titre.statut === "termine" && edite.statut !== "termine") titre = terminer(titre);
  if (statut && statut !== titre.statut) statut = titre.statut; // on suit le titre dans son nouvel onglet
  changer(edite.id ?? crypto.randomUUID(), titre);
});

$("supprimer").addEventListener("click", () => {
  const supprime = edite;
  $("fiche").close();
  changer(supprime.id, null);
  dire(`${supprime.titre} est supprimé.`, () => changer(supprime.id, supprime));
});

/* ---------- Ajout ---------- */
let recherche = null;
let attente;

$("ouvrir-ajout").addEventListener("click", () => {
  $("recherche").value = "";
  $("resultats").replaceChildren();
  $("recherche-info").textContent = cle ? "" : "Pour trouver les affiches automatiquement, ajoute ta clé TMDB dans les réglages.";
  $("ajout").showModal();
});
$("a-la-main").addEventListener("click", () => { $("ajout").close(); ouvrirFiche({ titre: $("recherche").value.trim() }); });
$("ajout").addEventListener("close", () => { clearTimeout(attente); recherche?.abort(); });
$("recherche").addEventListener("input", () => {
  clearTimeout(attente);
  recherche?.abort();
  if (cle) attente = setTimeout(lancerRecherche, 300);
});

async function lancerRecherche() {
  const texte = $("recherche").value.trim();
  $("resultats").replaceChildren();
  $("recherche-info").textContent = texte ? "Recherche…" : "";
  if (!texte) return;
  const { signal } = (recherche = new AbortController());
  try {
    const trouves = await chercher(cle, texte, signal);
    $("recherche-info").textContent = trouves.length ? "" : "Aucun résultat. Tu peux l'ajouter à la main.";
    $("resultats").replaceChildren(...trouves.map(resultat));
  } catch (e) {
    if (!signal.aborted) $("recherche-info").textContent = e.message;
  }
}

function resultat(trouve) {
  const existant = titres.find((t) => t.tmdb?.id === trouve.tmdb.id && t.tmdb.media === trouve.tmdb.media);
  const infos = [TYPES[trouve.type], trouve.annee, existant && "déjà dans ta liste"].filter(Boolean).join(" · ");
  const bouton = element("button", { type: "button" }, affiche({ ...trouve, titre: "" }),
    element("span", {}, element("b", { textContent: trouve.titre }), element("small", { textContent: infos })));
  bouton.addEventListener("click", async () => {
    bouton.disabled = true;
    let fiche = {};
    if (!existant && trouve.tmdb.media === "tv") {
      try { fiche = await details(cle, trouve.tmdb); } catch (e) { dire(e.message); }
    }
    if (!$("ajout").open) return; // fermé entre-temps
    $("ajout").close();
    ouvrirFiche(existant ?? { ...trouve, ...fiche });
  });
  return element("li", {}, bouton);
}

/* ---------- Réglages ---------- */
const formulaireReglages = $("reglages").querySelector("form");
$("ouvrir-reglages").addEventListener("click", () => {
  formulaireReglages.elements.cle.value = cle;
  $("reglages-erreur").textContent = "";
  $("reglages").showModal();
});
formulaireReglages.addEventListener("submit", async (evenement) => {
  evenement.preventDefault(); // on ne ferme qu'une fois la clé vérifiée et enregistrée
  const nouvelle = formulaireReglages.elements.cle.value.trim();
  $("reglages-erreur").textContent = "";
  try {
    if (nouvelle) await verifierCle(nouvelle);
    await fichierReglages.enregistrer({ cleTmdb: nouvelle });
  } catch (e) {
    $("reglages-erreur").textContent = e instanceof Conflit ? "Les réglages ont changé dans un autre onglet. Recharge la page."
      : e.message.startsWith("TMDB") ? e.message : "La clé n'est pas enregistrée. Vérifie que le serveur local tourne.";
    return;
  }
  cle = nouvelle;
  $("reglages").close();
  dire(cle ? "Clé enregistrée sur ce PC." : "Clé supprimée.");
});

for (const bouton of document.querySelectorAll("[data-fermer]")) {
  bouton.addEventListener("click", () => bouton.closest("dialog").close());
}
$("filtre-type").addEventListener("change", afficher);
$("filtre-texte").addEventListener("input", afficher);

try { cle = (await fichierReglages.charger())?.cleTmdb ?? ""; } catch { dire("Impossible de lire tes réglages."); }
await charger();
document.body.dataset.pret = "";
