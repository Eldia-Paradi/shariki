// Petit serveur local, sans dépendance, pour lancer shariki seul. Dans paradi, c'est le serveur de paradi qui sert le site.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import { adresseLocale, servirDonnees } from "./donnees.mjs";

const PORT = 8001;
const PAGES = new Set(["index.html", "style.css", "app.js", "liste.js", "demo.js", "stockage.js", "tmdb.js", "tmdb.svg"]);
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml" };

// `donnees` : dossier des données, remplacé par un dossier vide dans les tests
export const creerServeur = (donnees = new URL("data/", import.meta.url)) => createServer(async (req, res) => {
  const refuser = (code) => { res.writeHead(code); res.end(String(code)); };
  try {
    if (!adresseLocale(req)) return refuser(403);
    const chemin = new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
    const nom = /^data\/([\w-]+\.json)$/.exec(chemin)?.[1];
    if (nom) return await servirDonnees(req, res, fileURLToPath(new URL(nom, donnees)));
    if (!PAGES.has(chemin)) return refuser(404);
    const contenu = await readFile(new URL(chemin, import.meta.url));
    res.writeHead(200, { "Content-Type": `${TYPES[extname(chemin)]}; charset=utf-8`, "Cache-Control": "no-cache" });
    res.end(contenu);
  } catch (e) {
    console.error(e);
    if (res.headersSent) res.destroy();
    else refuser(500);
  }
});

if (import.meta.main) {
  creerServeur()
    .on("error", (e) => {
      console.error(e.code === "EADDRINUSE" ? `Le port ${PORT} est déjà utilisé. Ferme l'autre serveur puis relance.` : e.message);
      process.exit(1);
    })
    .listen(PORT, "localhost", () => console.log(`Shariki ouvert sur http://localhost:${PORT}`));
}
