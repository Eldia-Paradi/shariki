// Outils communs aux tests : le vrai serveur sur un dossier vide, Chrome, un faux TMDB, et la mesure de la couverture.
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { once } from "node:events";
import { Session } from "node:inspector/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import MCR from "monocart-coverage-reports";
import options from "./couverture.config.mjs";
import { creerServeur } from "../server.mjs";

export const ajouterMesures = (mesures) => MCR(options).add(mesures);

// Les vraies données de data/ ne sont jamais touchées
export async function ouvrirServeur() {
  const dossier = await mkdtemp(join(tmpdir(), "shariki-"));
  const serveur = creerServeur(pathToFileURL(join(dossier, "data") + "/"));
  serveur.listen(0, "localhost");
  await once(serveur, "listening");
  return {
    adresse: `http://localhost:${serveur.address().port}/`,
    port: serveur.address().port,
    lire: async (nom) => JSON.parse(await readFile(join(dossier, "data", nom), "utf8")),
    ecrire: (nom, texte) => writeFile(join(dossier, "data", nom), texte),
    fermer: async () => { serveur.closeAllConnections(); serveur.close(); await rm(dossier, { recursive: true, force: true }); },
  };
}

// Mesure le code exécuté par Node ; liste.js est réuni avec les mesures de la page
export async function mesurerNode() {
  const session = new Session();
  session.connect();
  await session.post("Profiler.enable");
  await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });
  return async () => {
    const { result } = await session.post("Profiler.takePreciseCoverage");
    const modules = result.filter((m) => /\/(server\.mjs|donnees\.mjs|liste\.js)$/.test(m.url));
    for (const m of modules) {
      m.source = await readFile(fileURLToPath(m.url), "utf8");
      if (m.url.endsWith("/liste.js")) m.url = "http://shariki.test/liste.js";
    }
    session.disconnect();
    await ajouterMesures(modules);
  };
}
