import test, { after } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DEMO } from "../demo.js";
import { estAJour, filtrer, plusUn, progression, terminer, verifier } from "../liste.js";
import { mesurerNode } from "./outils.mjs";

after(await mesurerNode());

const serie = (champs) => ({ id: "a", type: "serie", titre: "Série", statut: "en_cours", saison: 1, episode: 0, modifie: "2026-01-01", ...champs });

test("+1 passe à la saison suivante", () => {
  const suite = plusUn(serie({ saisons: [2, 3], episode: 2 }));
  assert.deepEqual([suite.saison, suite.episode, suite.statut], [2, 1, "en_cours"]);
});

test("+1 termine une série finie, mais pas une série encore diffusée", () => {
  const avant = serie({ saisons: [3], episode: 2 });
  assert.equal(plusUn({ ...avant, finie: true }).statut, "termine");
  assert.equal(plusUn({ ...avant, finie: false }).statut, "en_cours");
});

test("+1 ne dépasse pas le dernier épisode connu", () => {
  const vue = serie({ saisons: [3], episode: 3 });
  assert.ok(estAJour(vue));
  assert.equal(plusUn(vue), vue);
});

test("+1 compte librement quand les saisons sont inconnues ou en retard", () => {
  assert.equal(plusUn(serie({ statut: "a_voir" })).statut, "en_cours");
  assert.equal(plusUn(serie({ episode: 41 })).episode, 42);
  assert.equal(plusUn(serie({ saisons: [12], saison: 2, episode: 4 })).episode, 5);
  assert.equal(plusUn(serie({ saisons: [12], episode: 30 })).episode, 31);
});

test("un film se termine d'un coup", () => {
  const film = { ...serie(), type: "film", saison: undefined };
  assert.equal(plusUn(film).statut, "termine");
  assert.equal(terminer(film).episode, 0);
  assert.deepEqual(progression(film), { texte: "", part: null });
});

test("progression et fin de série", () => {
  assert.deepEqual(progression(serie({ saisons: [10, 10], saison: 2, episode: 5 })), { texte: "S2 É5 / 10", part: 0.75 });
  assert.deepEqual(progression(serie({ episode: 4 })), { texte: "S1 É4", part: null });
  const fin = terminer(serie({ saisons: [10, 8] }));
  assert.deepEqual([fin.saison, fin.episode], [2, 8]);
});

test("filtres sans tenir compte des accents, le plus récent d'abord", () => {
  const titres = [serie({ titre: "Élite" }), serie({ titre: "Elite 2", modifie: "2026-02-01" }), serie({ titre: "Autre", type: "anime", statut: "a_voir" })];
  assert.deepEqual(filtrer(titres, { texte: "elite" }).map((t) => t.titre), ["Elite 2", "Élite"]);
  assert.equal(filtrer(titres, { type: "anime", statut: "a_voir" }).length, 1);
});

test("un fichier abîmé est refusé, l'exemple et la démonstration sont acceptés", async () => {
  const exemple = JSON.parse(await readFile(new URL("../data/exemple.json", import.meta.url), "utf8"));
  assert.equal(verifier(exemple).length, 2);
  verifier({ version: 1, titres: DEMO.map((t) => ({ ...t, id: "x", modifie: "" })) });
  for (const faux of [null, [], { version: 2, titres: [] }, { version: 1, titres: [null] }, { version: 1, titres: [serie({ statut: "?" })] }, { version: 1, titres: [serie({ saison: "1" })] }]) {
    assert.throws(() => verifier(faux));
  }
});
