// Couverture du serveur et de la page.
export default {
  name: "Couverture de Shariki",
  outputDir: "coverage",
  reports: ["v8", "console-details"],
  entryFilter: (entree) => /\/(server\.mjs|donnees\.mjs|app\.js|liste\.js|demo\.js|stockage\.js|tmdb\.js)$/.test(entree.url),
};
