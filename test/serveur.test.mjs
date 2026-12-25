import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { request } from "node:http";
import { mesurerNode, ouvrirServeur } from "./outils.mjs";

const finir = await mesurerNode();
let s;
before(async () => { s = await ouvrirServeur(); });
after(async () => { await s.fermer(); await finir(); });

const demander = (path, { method = "GET", headers = {}, corps } = {}) => new Promise((ok, ko) => {
  request({ port: s.port, host: "localhost", path, method, headers }, async (res) => {
    let texte = "";
    for await (const morceau of res) texte += morceau;
    ok({ code: res.statusCode, etag: res.headers.etag, texte });
  }).on("error", ko).end(corps);
});
const envoyer = (corps, headers) => demander("/data/essai.json", { method: "PUT", corps, headers: { origin: s.adresse.slice(0, -1), ...headers } });

test("sert les pages du site et rien d'autre", async () => {
  assert.match((await demander("/")).texte, /<title>Shariki/);
  for (const chemin of ["/package.json", "/.git/config", "/../server.mjs", "/data/../server.mjs", "/data/liste.json.bak"]) {
    assert.equal((await demander(chemin)).code, 404, chemin);
  }
});

test("enregistre, garde la version précédente et refuse une version dépassée", async () => {
  assert.equal((await demander("/data/essai.json")).code, 404);
  const un = await envoyer('{"n":1}', { "if-none-match": "*" });
  assert.equal(un.code, 204);
  assert.equal((await demander("/data/essai.json")).etag, un.etag);
  assert.equal((await envoyer('{"n":2}', { "if-match": un.etag })).code, 204);
  assert.deepEqual([await s.lire("essai.json"), await s.lire("essai.json.bak")], [{ n: 2 }, { n: 1 }]);

  assert.equal((await envoyer('{"n":3}', { "if-match": un.etag })).code, 412);
  assert.equal((await envoyer('{"n":3}', { "if-none-match": "*" })).code, 412);
  assert.equal((await envoyer('{"n":3}')).code, 412);
  assert.deepEqual(await s.lire("essai.json"), { n: 2 });
});

test("deux envois en même temps : un seul passe", async () => {
  const { etag } = await demander("/data/essai.json");
  const codes = await Promise.all([envoyer('{"n":4}', { "if-match": etag }), envoyer('{"n":5}', { "if-match": etag })]);
  assert.deepEqual(codes.map((r) => r.code).sort(), [204, 412]);
});

test("refuse un autre site, un contenu invalide ou trop gros", async () => {
  assert.equal((await envoyer("{}", { origin: "https://ailleurs.test" })).code, 403);
  assert.equal((await demander("/data/essai.json", { method: "PUT", corps: "{}" })).code, 403);
  assert.equal((await demander("/data/essai.json", { headers: { host: "ailleurs.test" } })).code, 403);
  assert.equal((await demander("/data/essai.json", { method: "DELETE" })).code, 405);
  assert.equal((await envoyer("{")).code, 400);
  assert.equal((await envoyer("1".repeat(10_000_001))).code, 413);
});
