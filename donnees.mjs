// Lit et enregistre un fichier JSON de data/. Le même fichier existe dans paradi, qui sert le site intégré.
// Chaque envoi doit citer la version qu'il remplace (ETag) : un onglet resté ouvert ne peut pas écraser une liste plus récente.
import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const TAILLE_MAX = 10_000_000;
const version = (contenu) => `"${createHash("sha256").update(contenu).digest("hex").slice(0, 32)}"`;
const lire = (fichier) => readFile(fichier).catch((e) => { if (e.code === "ENOENT") return null; throw e; });

let file = Promise.resolve(); // les écritures passent une par une

// Refuse les autres sites web : ils ne doivent ni lire ni modifier les données.
export const adresseLocale = (req) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? "");

export async function servirDonnees(req, res, fichier) {
  const repondre = (code, entetes = {}, corps) => { res.writeHead(code, { "Cache-Control": "no-store", ...entetes }); res.end(corps); };

  if (req.method === "GET" || req.method === "HEAD") {
    const contenu = await lire(fichier);
    if (!contenu) return repondre(404);
    return repondre(200, { "Content-Type": "application/json; charset=utf-8", ETag: version(contenu) }, req.method === "GET" ? contenu : undefined);
  }
  if (req.method !== "PUT") return repondre(405, { Allow: "GET, HEAD, PUT" });
  if (req.headers.origin !== `http://${req.headers.host}`) return repondre(403);

  const morceaux = [];
  let taille = 0;
  for await (const morceau of req) {
    taille += morceau.length;
    if (taille <= TAILLE_MAX) morceaux.push(morceau);
  }
  if (taille > TAILLE_MAX) return repondre(413);
  const contenu = Buffer.concat(morceaux);
  try { JSON.parse(contenu); } catch { return repondre(400); }

  const ecriture = file.then(async () => {
    const actuel = await lire(fichier);
    const attendu = actuel ? req.headers["if-match"] === version(actuel) : req.headers["if-none-match"] === "*";
    if (!attendu) return repondre(412);
    try { await mkdir(dirname(fichier)); } catch (e) {
      if (e.code === "ENOENT") return repondre(404); // le site n'existe pas
      if (e.code !== "EEXIST") throw e;
    }
    if (actuel) await copyFile(fichier, fichier + ".bak");
    await writeFile(fichier + ".tmp", contenu); // puis remplacement d'un coup : jamais de fichier à moitié écrit
    await rename(fichier + ".tmp", fichier);
    repondre(204, { ETag: version(contenu) });
  });
  file = ecriture.catch(() => {});
  await ecriture;
}
