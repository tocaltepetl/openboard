// Worker de juegos.tocaltepetl.org. Los juegos y la portada son archivos estáticos que
// Cloudflare sirve sin pasar por aquí; solo /api/* llega a este código
// (assets.run_worker_first en wrangler.jsonc).
// - POST /api/reporte: «Reportar o sugerir» sin cuenta; abre la issue a nombre del bot
//   (servicios/reportes.js).
// Ningún juego depende de este Worker: si falla, el juego ofrece abrir la issue en GitHub o
// copiar el reporte. Ver docs/decisiones.md.

import {recibirReporte} from "./reportes.js";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {status, headers: {"content-type": "application/json; charset=utf-8", "cache-control": "no-store"}});

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname === "/api/reporte") return await recibirReporte(req, env, url);
    } catch (e) {
      console.error(e);
      return json({error: "no disponible"}, 503);
    }
    if (url.pathname.startsWith("/api/")) return json({error: "no existe"}, 404);
    return env.ASSETS.fetch(req);
  },
};
