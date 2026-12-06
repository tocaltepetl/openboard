// Pruebas del Worker de reportes, sin red: fetch se reemplaza por funciones falsas.
import {test} from "node:test";
import assert from "node:assert/strict";
import {validar, armarIssue, bloque, titulo, recibirReporte, verificarTurnstile, TIPOS, MAX_CUERPO} from "../reportes.js";
import worker from "../worker.js";

const BASE = {tipo: "error", juego: "comarca", que_paso: "El dado no tira", que_esperabas: "Que salga un número",
  tecnicos: {version: "v1.2.0", navegador: "Firefox 140", sistema: "Linux", pantalla: "1280×720", pagina: "/comarca/",
    partida: "https://juegos.tocaltepetl.org/comarca/#v=1&s=ABCDEF"}};

test("valida los tres tipos y los datos técnicos opcionales", () => {
  for (const tipo of Object.keys(TIPOS)) assert.ok(validar({...BASE, tipo}).datos, tipo);
  assert.deepEqual(validar({...BASE, tecnicos: undefined}).datos.tecnicos, {});
  assert.deepEqual(validar({...BASE, tecnicos: {version: "", partida: null}}).datos.tecnicos, {});
  assert.equal(validar({...BASE, juego: "sitio"}).datos.juego, "sitio");
  assert.equal(validar({...BASE, que_esperabas: undefined}).datos.que_esperabas, "");
  // Ignora datos técnicos que no conoce.
  assert.equal(validar({...BASE, tecnicos: {correo: "a@b.c"}}).datos.tecnicos.correo, undefined);
});

test("rechaza valores inválidos", () => {
  assert.equal(validar(null).error, "json");
  assert.equal(validar([]).error, "json");
  assert.equal(validar({...BASE, tipo: "otro"}).error, "tipo");
  assert.equal(validar({...BASE, tipo: "__proto__"}).error, "tipo");
  assert.equal(validar({...BASE, juego: "ajedrez"}).error, "juego");
  assert.equal(validar({...BASE, que_paso: "   "}).error, "que_paso");
  assert.equal(validar({...BASE, que_paso: 5}).error, "que_paso");
  assert.equal(validar({...BASE, que_paso: "x".repeat(2001)}).error, "que_paso");
  assert.equal(validar({...BASE, que_esperabas: "x".repeat(2001)}).error, "que_esperabas");
  assert.equal(validar({...BASE, tecnicos: "hola"}).error, "tecnicos");
  assert.equal(validar({...BASE, tecnicos: {version: "x".repeat(41)}}).error, "tecnicos");
});

test("el texto libre no puede salir del bloque de código", () => {
  const b = bloque("hola\n```\n@alguien [x](https://spam)\n```");
  const cerca = b.split("\n")[0].replace("text", "");
  assert.ok(cerca.length >= 4);
  assert.ok(b.endsWith("\n" + cerca));
  assert.ok(!b.slice(cerca.length + 4, -cerca.length - 1).includes(cerca));
  assert.equal(bloque(""), "_(sin respuesta)_");
});

test("el título no lleva menciones ni referencias y es corto", () => {
  assert.equal(titulo("Hola @octocat #12\n  adiós"), "Hola octocat 12 adiós");
  assert.ok(titulo("x".repeat(200)).length <= 80);
});

test("arma la issue con etiquetas, juego y datos técnicos", () => {
  const i = armarIssue(validar({...BASE, que_paso: "@octocat ayuda"}).datos);
  assert.deepEqual(i.labels, ["algo-no-funciona", "via-web", "juego:comarca"]);
  assert.match(i.title, /^Algo no funciona \(Comarca\): octocat ayuda$/);
  assert.match(i.body, /```text\n@octocat ayuda\n```/);
  assert.match(i.body, /Versión: v1\.2\.0\nNavegador: Firefox 140/);
  assert.match(i.body, /Código de la partida: https:\/\/juegos\.tocaltepetl\.org\/comarca\/#v=1&s=ABCDEF/);
  const sitio = armarIssue(validar({...BASE, tipo: "idea", juego: "sitio", tecnicos: {}}).datos);
  assert.deepEqual(sitio.labels, ["tengo-una-idea", "via-web"]);
  assert.match(sitio.body, /la persona los quitó/);
  assert.deepEqual(armarIssue(validar({...BASE, tipo: "regla", juego: "rebote"}).datos).labels,
    ["no-entendi-una-regla", "via-web", "juego:rebote"]);
});

test("Turnstile: sin secreto no verifica; con secreto pregunta a Cloudflare", async () => {
  assert.equal(await verificarTurnstile({}, "t"), false);
  const ok = async () => new Response(JSON.stringify({success: true}));
  const no = async () => new Response(JSON.stringify({success: false}));
  assert.equal(await verificarTurnstile({TURNSTILE_SECRET: "s"}, "t", "1.2.3.4", ok), true);
  assert.equal(await verificarTurnstile({TURNSTILE_SECRET: "s"}, "t", "", no), false);
  assert.equal(await verificarTurnstile({TURNSTILE_SECRET: "s"}, "", "", ok), false);
  assert.equal(await verificarTurnstile({TURNSTILE_SECRET: "s"}, "t", "", async () => new Response("", {status: 500})), false);
});

const pedir = (body, {host = "juegos.tocaltepetl.org", method = "POST", origin} = {}) => [
  new Request(`https://${host}/api/reporte`, {method, headers: origin ? {origin} : {},
    body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined}),
  new URL(`https://${host}/api/reporte`),
];
const PROD = {TURNSTILE_SECRET: "s", GITHUB_TOKEN: "g"};
const nunca = () => { throw new Error("no debe llamar a la red"); };

test("en producción con secretos verifica y abre la issue", async () => {
  const llamadas = [];
  const fetchFn = async (u, init) => {
    llamadas.push([String(u), init]);
    if (String(u).includes("turnstile")) return new Response(JSON.stringify({success: true}));
    return new Response(JSON.stringify({number: 42, html_url: "https://github.com/tocaltepetl/openboard/issues/42"}));
  };
  const [req, url] = pedir({...BASE, turnstile: "t"}, {origin: "https://juegos.tocaltepetl.org"});
  const r = await recibirReporte(req, PROD, url, fetchFn);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), {ok: true, issue: 42, url: "https://github.com/tocaltepetl/openboard/issues/42", publicado: true});
  const gh = llamadas.find(([u]) => u === "https://api.github.com/repos/tocaltepetl/openboard/issues");
  assert.ok(gh);
  assert.equal(gh[1].headers.authorization, "Bearer g");
  assert.deepEqual(JSON.parse(gh[1].body).labels, ["algo-no-funciona", "via-web", "juego:comarca"]);
});

test("sin secretos, en vista previa o en local valida pero no publica", async () => {
  let [req, url] = pedir(BASE);
  assert.deepEqual(await (await recibirReporte(req, {}, url, nunca)).json(), {ok: true, issue: null, publicado: false});
  [req, url] = pedir(BASE);
  assert.equal((await (await recibirReporte(req, {GITHUB_TOKEN: "g"}, url, nunca)).json()).publicado, false);
  const ok = async () => new Response(JSON.stringify({success: true}));
  [req, url] = pedir({...BASE, turnstile: "t"}, {host: "pr-7-juegos.tocaltepetl.workers.dev"});
  assert.equal((await (await recibirReporte(req, PROD, url, ok)).json()).publicado, false);
  [req, url] = pedir({...BASE, turnstile: "t"}, {host: "localhost:8790"});
  assert.equal((await (await recibirReporte(req, PROD, url, ok)).json()).publicado, false);
});

test("rechaza si Turnstile falla, y finge éxito con el campo trampa", async () => {
  const no = async () => new Response(JSON.stringify({success: false}));
  let [req, url] = pedir({...BASE, turnstile: "t"});
  const r = await recibirReporte(req, PROD, url, no);
  assert.equal(r.status, 403);
  assert.equal((await r.json()).error, "verificacion");
  [req, url] = pedir({...BASE, web: "https://spam"});
  assert.deepEqual(await (await recibirReporte(req, PROD, url, nunca)).json(), {ok: true, issue: null});
});

test("método, origen, tamaño, JSON y límite por IP", async () => {
  let [req, url] = pedir(null, {method: "GET"});
  let r = await recibirReporte(req, PROD, url, nunca);
  assert.equal(r.status, 405);
  assert.equal(r.headers.get("allow"), "POST");
  [req, url] = pedir(BASE, {origin: "https://otro.example"});
  assert.equal((await recibirReporte(req, PROD, url, nunca)).status, 403);
  [req, url] = pedir(BASE, {origin: "null"});
  assert.equal((await recibirReporte(req, PROD, url, nunca)).status, 403);
  [req, url] = pedir("x".repeat(MAX_CUERPO + 1));
  assert.equal((await recibirReporte(req, PROD, url, nunca)).status, 413);
  [req, url] = pedir("{roto");
  assert.equal((await recibirReporte(req, PROD, url, nunca)).status, 400);
  [req, url] = pedir({...BASE, tipo: "nada"});
  r = await recibirReporte(req, PROD, url, nunca);
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, "tipo");
  // El límite usa la IP solo como llave; no la guarda ni la devuelve.
  const llaves = [];
  const env = {...PROD, LIMITE_REPORTE: {limit: async ({key}) => { llaves.push(key); return {success: false}; }}};
  req = new Request("https://juegos.tocaltepetl.org/api/reporte", {method: "POST", headers: {"cf-connecting-ip": "203.0.113.9"}, body: JSON.stringify(BASE)});
  r = await recibirReporte(req, env, new URL(req.url), nunca);
  assert.equal(r.status, 429);
  assert.deepEqual(llaves, ["203.0.113.9"]);
  assert.ok(!(await r.text()).includes("203.0.113.9"));
});

test("el Worker enruta /api/*, responde 404 a lo demás de /api y sirve los archivos", async () => {
  const env = {ASSETS: {fetch: async () => new Response("página")}};
  assert.equal((await worker.fetch(new Request("https://juegos.tocaltepetl.org/api/otra"), env)).status, 404);
  assert.equal((await worker.fetch(new Request("https://juegos.tocaltepetl.org/api/reporte"), env)).status, 405);
  assert.equal(await (await worker.fetch(new Request("https://juegos.tocaltepetl.org/comarca/"), env)).text(), "página");
  // Sin secretos responde que no publicó, sin tocar la red.
  const req = new Request("https://juegos.tocaltepetl.org/api/reporte", {method: "POST", body: JSON.stringify(BASE)});
  assert.equal((await (await worker.fetch(req, {})).json()).publicado, false);
});
