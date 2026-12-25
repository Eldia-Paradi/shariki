// Un fichier de data/, lu puis enregistré par le serveur local.
export class Conflit extends Error {}

export class Fichier {
  #version = null;
  #file = Promise.resolve();
  constructor(nom) { this.adresse = `data/${nom}.json`; }

  // Rend null quand le fichier n'existe pas encore
  async charger() {
    const reponse = await fetch(this.adresse, { cache: "no-store" });
    if (reponse.status === 404) { this.#version = null; return null; }
    if (!reponse.ok) throw new Error(`erreur ${reponse.status}`);
    const contenu = await reponse.json();
    this.#version = reponse.headers.get("ETag");
    return contenu;
  }

  // Les envois se suivent, dans l'ordre des clics
  enregistrer(contenu) {
    const corps = JSON.stringify(contenu, null, 2);
    const envoi = this.#file.then(async () => {
      const reponse = await fetch(this.adresse, {
        method: "PUT", body: corps,
        headers: { "Content-Type": "application/json", ...(this.#version ? { "If-Match": this.#version } : { "If-None-Match": "*" }) },
      });
      if (reponse.status === 412) throw new Conflit();
      // Un serveur qui ne sait pas enregistrer peut répondre 200 : seul 204 confirme
      if (reponse.status !== 204) throw new Error(`erreur ${reponse.status}`);
      this.#version = reponse.headers.get("ETag");
    });
    this.#file = envoi.catch(() => {});
    return envoi;
  }
}
