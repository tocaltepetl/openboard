// «Reportar o sugerir» sin cuenta de GitHub: POST /api/reporte.
// Portado de POST /api/solicitud de tocaltepetl/estado-gob (src/solicitudes.js), con los
// mismos cuidados:
// - El texto libre va dentro de un bloque de código: GitHub no convierte ahí @menciones,
//   #referencias ni enlaces, así que nadie usa al bot para avisar a terceros o publicar
//   enlaces con formato. En el título se quitan @ y #.
// - Antispam antes de GitHub: Cloudflare Turnstile, límite por IP con el binding de rate
//   limit (la IP solo es la llave en memoria; no se guarda), un campo trampa y límites de
//   tamaño.
// - No se pide correo ni se guarda nada: el seguimiento es en la issue, y la página da el
//   enlace.
// - Solo el dominio de producción publica, y solo si tiene los dos secretos
//   (TURNSTILE_SECRET y GITHUB_TOKEN). En vistas previas, en local o sin secretos se valida
//   y se responde {publicado: false}; el juego ofrece entonces «Abrir en GitHub» y
//   «Copiar reporte».
// Ver docs/decisiones.md («Reportar o sugerir sin cuenta»).

export const PROD_HOST = "juegos.tocaltepetl.org";
export const REPO = "tocaltepetl/openboard";
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

// Los tres tipos del formulario. La etiqueta se llama igual que en .github/ISSUE_TEMPLATE.
export const TIPOS = {
  error: {etiqueta: "algo-no-funciona", titulo: "Algo no funciona", pregunta: "¿Qué pasó?", espera: "¿Qué esperabas que pasara?"},
  idea: {etiqueta: "tengo-una-idea", titulo: "Idea", pregunta: "¿Cuál es tu idea?", espera: "¿Para qué serviría?"},
  regla: {etiqueta: "no-entendi-una-regla", titulo: "No entendí una regla", pregunta: "¿Qué regla o qué momento no entendiste?", espera: "¿Qué esperabas que pasara?"},
};
// Dónde se puede reportar. «sitio» es la portada o algo de todo el sitio (sin etiqueta de juego).
export const JUEGOS = {comarca: "Comarca", rebote: "Rebote", escalera: "Escalera", sitio: "Portada (todo el sitio)"};
// Datos técnicos que acepta, en este orden, con su tamaño máximo. Todos son opcionales:
// la persona ve cada uno antes de enviar y puede quitarlo.
export const TECNICOS = [
  ["version", "Versión", 40],
  ["navegador", "Navegador", 80],
  ["sistema", "Sistema", 60],
  ["pantalla", "Pantalla", 80],
  ["pagina", "Página", 200],
  ["partida", "Código de la partida", 3000],
];
export const MAX_TEXTO = 2000;
export const MAX_CUERPO = 12000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {status, headers: {"content-type": "application/json; charset=utf-8", "cache-control": "no-store"}});

// Texto de una línea o párrafo: recorta, quita caracteres de control y limita.
// Devuelve null si se pasa del largo.
function texto(v, max, {lineas = false} = {}) {
  if (typeof v !== "string") return "";
  const s = v.replace(lineas ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, " ").trim();
  return s.length > max ? null : s;
}

// Devuelve {datos} normalizados o {error: "campo"}.
export function validar(b) {
  if (!b || typeof b !== "object" || Array.isArray(b)) return {error: "json"};
  if (!Object.hasOwn(TIPOS, b.tipo)) return {error: "tipo"};
  if (!Object.hasOwn(JUEGOS, b.juego)) return {error: "juego"};
  const que_paso = texto(b.que_paso, MAX_TEXTO, {lineas: true});
  if (!que_paso) return {error: "que_paso"};
  const que_esperabas = texto(b.que_esperabas ?? "", MAX_TEXTO, {lineas: true});
  if (que_esperabas === null) return {error: "que_esperabas"};
  const tecnicos = {};
  const t = b.tecnicos ?? {};
  if (typeof t !== "object" || Array.isArray(t)) return {error: "tecnicos"};
  for (const [k, , max] of TECNICOS) {
    if (t[k] === undefined || t[k] === null || t[k] === "") continue;
    const v = texto(t[k], max);
    if (v === null || v === "") return {error: "tecnicos"};
    tecnicos[k] = v;
  }
  return {datos: {tipo: b.tipo, juego: b.juego, que_paso, que_esperabas, tecnicos}};
}

// Bloque de código que no puede cerrarse desde dentro.
export function bloque(s) {
  if (!s) return "_(sin respuesta)_";
  const largo = Math.max(3, ...[...s.matchAll(/`+/g)].map((m) => m[0].length + 1));
  const cerca = "`".repeat(largo);
  return `${cerca}text\n${s}\n${cerca}`;
}

// Para títulos: sin @ ni # que GitHub pueda enlazar, una línea, corto.
export function titulo(s) {
  const t = s.replace(/[@#]/g, "").replace(/\s+/g, " ").trim();
  return t.length > 80 ? t.slice(0, 79).trimEnd() + "…" : t;
}

export function armarIssue(d) {
  const tipo = TIPOS[d.tipo];
  const resumen = d.que_paso.replace(/\s+/g, " ").slice(0, 50);
  const tecnicos = TECNICOS.filter(([k]) => d.tecnicos[k]).map(([k, nombre]) => `${nombre}: ${d.tecnicos[k]}`).join("\n");
  const labels = [tipo.etiqueta, "via-web"];
  if (d.juego !== "sitio") labels.push(`juego:${d.juego}`);
  return {
    title: titulo(`${tipo.titulo} (${JUEGOS[d.juego]}): ${resumen}`),
    labels,
    body: [
      "### Juego", JUEGOS[d.juego],
      `### ${tipo.pregunta}`, bloque(d.que_paso),
      `### ${tipo.espera}`, bloque(d.que_esperabas),
      "### Datos técnicos", tecnicos ? bloque(tecnicos) : "_(la persona los quitó)_",
    ].join("\n\n") +
      "\n\n---\n_Enviado desde el juego, sin cuenta de GitHub. Quien lo envió no recibe avisos: responde aquí; tiene el enlace a esta issue para volver a verla._",
  };
}

export async function verificarTurnstile(env, token, ip, fetchFn = fetch) {
  if (!env.TURNSTILE_SECRET) return false;
  if (typeof token !== "string" || !token || token.length > 2048) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  const res = await fetchFn(TURNSTILE_URL, {method: "POST", body: form});
  if (!res.ok) return false;
  const r = await res.json();
  return r.success === true;
}

export async function gh(env, ruta, init = {}, fetchFn = fetch) {
  const res = await fetchFn("https://api.github.com" + ruta, {
    ...init,
    headers: {
      "authorization": `Bearer ${env.GITHUB_TOKEN}`,
      "accept": "application/vnd.github+json",
      "content-type": "application/json",
      "user-agent": "openboard-reportes",
      "x-github-api-version": "2022-11-28",
    },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${await res.text()}`);
  return res.json();
}

function mismoOrigen(origin, url) {
  if (!origin) return true;                 // sin cabecera Origin (p. ej. curl): lo decide lo demás
  try { return new URL(origin).host === url.host; } catch { return false; }   // «null» (file://) no
}

export async function recibirReporte(req, env, url, fetchFn = fetch) {
  if (req.method !== "POST") return new Response(JSON.stringify({error: "usa POST"}), {
    status: 405, headers: {"content-type": "application/json; charset=utf-8", "allow": "POST"},
  });
  if (!mismoOrigen(req.headers.get("origin"), url)) return json({error: "origen"}, 403);
  const ip = req.headers.get("cf-connecting-ip") || "";
  if (env.LIMITE_REPORTE) {
    const {success} = await env.LIMITE_REPORTE.limit({key: ip || "?"});
    if (!success) return json({error: "demasiadas"}, 429);
  }
  const crudo = await req.text();
  if (crudo.length > MAX_CUERPO) return json({error: "grande"}, 413);
  let b;
  try { b = JSON.parse(crudo); } catch { return json({error: "json"}, 400); }
  // Campo trampa: invisible para personas; si viene lleno, se finge éxito sin publicar.
  if (b && typeof b === "object" && b.web) return json({ok: true, issue: null});
  const {datos, error} = validar(b);
  if (error) return json({error}, 400);
  // Sin secreto no hay con qué verificar, pero tampoco se publica (abajo): se responde
  // {publicado: false} para que el juego ofrezca las otras vías.
  if (env.TURNSTILE_SECRET && !(await verificarTurnstile(env, b.turnstile, ip, fetchFn))) {
    return json({error: "verificacion"}, 403);
  }

  const issue = armarIssue(datos);
  // Publicar exige producción y los dos secretos: así nunca se publica sin Turnstile.
  if (url.hostname !== PROD_HOST || !env.GITHUB_TOKEN || !env.TURNSTILE_SECRET) {
    return json({ok: true, issue: null, publicado: false});
  }
  const r = await gh(env, `/repos/${REPO}/issues`, {method: "POST", body: JSON.stringify(issue)}, fetchFn);
  return json({ok: true, issue: r.number, url: r.html_url, publicado: true});
}
