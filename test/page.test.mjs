import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { ajouterMesures, ouvrirServeur } from "./outils.mjs";

let navigateur;
before(async () => { navigateur = await chromium.launch({ channel: "chrome" }); });
after(() => navigateur?.close());

const RESULTATS = [
  { media_type: "tv", id: 7, name: "Animé test", first_air_date: "2024-01-05", genre_ids: [16], origin_country: ["JP"], poster_path: "/a.jpg" },
  { media_type: "movie", id: 7, title: "Film test", release_date: "", genre_ids: [16], poster_path: null },
  { media_type: "person", id: 9, name: "Quelqu'un" },
];
const JETON = "jeton-".repeat(20);

// `tmdb` : état du faux TMDB, modifiable pendant le test
async function avecPage(essai, { liste, cle, tmdb = {} } = {}) {
  const serveur = await ouvrirServeur();
  const contexte = await navigateur.newContext({ viewport: { width: 1000, height: 700 } });
  contexte.setDefaultTimeout(10_000);
  const page = await contexte.newPage();
  const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(e.message));
  await contexte.route(/^https:/, (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "api.themoviedb.org") return route.fulfill({ status: 404 });
    if (tmdb.panne) return route.abort();
    const jeton = route.request().headers().authorization;
    if (jeton !== `Bearer ${JETON}` && url.searchParams.get("api_key") !== "courte") return route.fulfill({ status: 401, json: {} });
    if (url.pathname.endsWith("/search/multi")) return route.fulfill({ json: { results: tmdb.vide ? [] : RESULTATS } });
    if (url.pathname.includes("/tv/")) {
      return route.fulfill({ json: { poster_path: "/a.jpg", status: "Returning Series", seasons: tmdb.saisons ?? [{ season_number: 0, episode_count: 5 }, { season_number: 1, episode_count: 2 }] } });
    }
    return route.fulfill({ json: {} });
  });
  const envoyer = (nom, data) => page.request.put(`${serveur.adresse}data/${nom}.json`, { data, headers: { origin: serveur.adresse.slice(0, -1), "if-none-match": "*" } });
  try {
    if (liste) await envoyer("liste", { version: 1, titres: liste });
    if (cle) await envoyer("reglages", { cleTmdb: cle });
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    const ouvrir = async () => { await page.goto(serveur.adresse); await page.locator("body[data-pret]").waitFor(); };
    await ouvrir();
    // Attend que le fichier corresponde : l'enregistrement suit l'affichage
    const attendreListe = async (condition) => {
      for (let i = 0; i < 100; i++) {
        const { titres } = await serveur.lire("liste.json").catch(() => ({ titres: [] }));
        if (condition(titres)) return titres;
        await new Promise((ok) => setTimeout(ok, 50));
      }
      assert.fail("la liste enregistrée n'est pas celle attendue");
    };
    await essai({ page, serveur, tmdb, ouvrir, attendreListe });
    assert.deepEqual(erreurs, []);
    // Le port change à chaque test : une adresse commune permet de réunir les mesures
    const mesures = (await page.coverage.stopJSCoverage()).filter((m) => m.url.startsWith(serveur.adresse));
    await ajouterMesures(mesures.map((m) => ({ ...m, url: m.url.replace(serveur.adresse, "http://shariki.test/") })));
  } finally {
    await contexte.close();
    await serveur.fermer();
  }
}
const titre = (champs) => ({ id: "a", type: "serie", titre: "Ma série", statut: "en_cours", saison: 1, episode: 1, modifie: "2026-01-01", ...champs });
const bouton = (page, name) => page.getByRole("button", { name, exact: true });

test("ajouter à la main, avancer, modifier, supprimer puis annuler", () => avecPage(async ({ page, attendreListe, ouvrir }) => {
  await page.getByText("Ta liste est vide").waitFor();
  await bouton(page, "Ajouter").click();
  await page.getByText("ajoute ta clé TMDB").waitFor();
  await page.locator("#recherche").fill("Mon animé");
  await bouton(page, "Ajouter à la main").click();
  await page.getByLabel("Commentaire").fill("<b>super</b>");
  await bouton(page, "Enregistrer").click();
  await attendreListe((l) => l[0]?.titre === "Mon animé" && l[0].statut === "a_voir");

  await bouton(page, "+1 épisode").click();
  await attendreListe((l) => l[0].episode === 1 && l[0].statut === "en_cours");
  await ouvrir(); // toujours là après rechargement
  await page.getByText("S1 É1").waitFor();

  await bouton(page, "Modifier Mon animé").click();
  assert.equal(await page.getByLabel("Commentaire").inputValue(), "<b>super</b>");
  await page.getByLabel("Note sur 10").fill("8.5");
  await page.locator("#fiche [name=statut]").selectOption("abandonne");
  await bouton(page, "Enregistrer").click();
  await page.locator(".note", { hasText: "8,5" }).waitFor();
  await attendreListe((l) => l[0].note === 8.5 && l[0].statut === "abandonne");

  await bouton(page, "Modifier Mon animé").click();
  await bouton(page, "Supprimer").click();
  await attendreListe((l) => l.length === 0);
  await bouton(page, "Annuler").click();
  await attendreListe((l) => l.length === 1);
}));

test("la démonstration s'ajoute puis se retire sans toucher aux vrais titres", () => avecPage(async ({ page, attendreListe }) => {
  await bouton(page, "Remplir avec des exemples").click();
  await page.getByText("Ta liste contient des exemples").waitFor();
  assert.equal(await page.locator(".carte").count(), 7);
  await bouton(page, "Ajouter").click();
  await bouton(page, "Ajouter à la main").click();
  await page.getByLabel("Titre", { exact: true }).fill("Un vrai film");
  await page.locator("#fiche [name=type]").selectOption("film");
  await bouton(page, "Enregistrer").click();
  await attendreListe((l) => l.length === 8);
  await bouton(page, "Retirer les exemples").click();
  const [reste, ...autres] = await attendreListe((l) => l.length === 1);
  assert.deepEqual([reste.titre, autres.length], ["Un vrai film", 0]);
  await bouton(page, "Vu").click();
  await attendreListe((l) => l[0].statut === "termine");
}));

test("filtrer par type, par statut et par nom", () => avecPage(async ({ page }) => {
  const noms = () => page.locator(".carte h2").allTextContents();
  assert.deepEqual(await noms(), ["Ma série"]); // « En cours » d'abord
  await page.getByRole("button", { name: /^Tout/ }).click();
  assert.equal((await noms()).length, 2);
  await page.locator("#filtre-type").selectOption("film");
  assert.deepEqual(await noms(), ["Été"]);
  await page.locator("#filtre-type").selectOption("");
  await page.locator("#filtre-texte").fill("ete");
  assert.deepEqual(await noms(), ["Été"]);
}, { liste: [titre(), { ...titre(), id: "b", type: "film", titre: "Été", statut: "termine" }] }));

test("la clé est vérifiée, puis sert à ajouter un titre depuis TMDB", () => avecPage(async ({ page, serveur, attendreListe, tmdb }) => {
  await bouton(page, "Réglages").click();
  await page.getByLabel(/Clé TMDB/).fill("fausse");
  await bouton(page, "Enregistrer").click();
  await page.getByText("TMDB refuse ta clé").waitFor();
  await page.getByLabel(/Clé TMDB/).fill(JETON);
  await bouton(page, "Enregistrer").click();
  await page.getByText("Clé enregistrée sur ce PC").waitFor();
  assert.deepEqual(await serveur.lire("reglages.json"), { cleTmdb: JETON });

  await bouton(page, "Ajouter").click();
  await page.locator("#recherche").fill("test");
  assert.equal(await page.locator("#resultats li").first().textContent(), "Animé testAnimé · 2024");
  assert.equal(await page.locator("#resultats li").count(), 2); // sans la personne
  await page.locator("#resultats button").first().click();
  await bouton(page, "Enregistrer").click();
  const [ajoute] = await attendreListe((l) => l.length === 1);
  assert.deepEqual([ajoute.type, ajoute.saisons, ajoute.finie, ajoute.affiche], ["anime", [2], false, "https://image.tmdb.org/t/p/w342/a.jpg"]);

  await bouton(page, "Ajouter").click();
  await page.locator("#recherche").fill("test");
  await page.getByText("déjà dans ta liste").waitFor();
  tmdb.vide = true;
  await page.locator("#recherche").fill("rien");
  await page.getByText("Aucun résultat").waitFor();
  tmdb.panne = true;
  await page.locator("#recherche").fill("panne");
  await page.getByText("TMDB ne répond pas").waitFor();
}));

test("au dernier épisode connu, +1 cherche les nouveaux", () => avecPage(async ({ page, attendreListe, tmdb }) => {
  await bouton(page, "+1 épisode").click();
  await page.getByText("Tu as vu tous les épisodes connus").waitFor();
  tmdb.saisons = [{ season_number: 1, episode_count: 3 }];
  await bouton(page, "+1 épisode").click();
  await attendreListe((l) => l[0].episode === 3 && l[0].saisons[0] === 3);
}, { cle: "courte", liste: [titre({ episode: 2, saisons: [2], finie: false, tmdb: { media: "tv", id: 7 } })] }));

test("un autre onglet a changé la liste : rien n'est écrasé", () => avecPage(async ({ page, serveur, attendreListe }) => {
  await serveur.ecrire("liste.json", JSON.stringify({ version: 1, titres: [titre({ titre: "Plus récente", episode: 9 })] }));
  await bouton(page, "+1 épisode").click();
  await page.getByText("a changé dans un autre onglet").waitFor();
  await attendreListe((l) => l[0].titre === "Plus récente" && l[0].episode === 9);
  await page.getByText("S1 É9").waitFor();
}, { liste: [titre()] }));

test("enregistrement impossible : prévenir, puis réessayer", () => avecPage(async ({ page, attendreListe }) => {
  await page.route("**/data/liste.json", (route) => route.fulfill({ status: 200, body: "{}" })); // serveur qui ne sait pas enregistrer
  await bouton(page, "+1 épisode").click();
  await page.getByText("n'est pas enregistrée").waitFor();
  await page.unroute("**/data/liste.json");
  await bouton(page, "Réessayer").click();
  await attendreListe((l) => l[0].episode === 2);
  await page.locator("#alerte").waitFor({ state: "hidden" });
}, { liste: [titre()] }));

test("un fichier abîmé bloque l'ajout au lieu d'être écrasé", () => avecPage(async ({ page, serveur, ouvrir }) => {
  await serveur.ecrire("liste.json", '{"version":1,"titres":[{}]}');
  await ouvrir();
  await page.getByText("Impossible de lire ta liste").waitFor();
  assert.ok(await bouton(page, "Ajouter").isDisabled());
  assert.ok(await page.locator("#ajouter-demo").isHidden());
}, { liste: [titre()] }));
