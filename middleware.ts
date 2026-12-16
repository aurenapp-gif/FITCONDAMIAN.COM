import { NextResponse, type NextRequest } from "next/server";
import { API_AREAS } from "./app/_panel/areas";
import { COOKIE, leerSesion } from "./app/_panel/auth";

// Protege el panel privado (/panel-fcd) y su API: sin sesión, al login.
// Todo lo del panel sale con cabeceras para que no se indexe ni se guarde en caché.
export const config = { matcher: ["/panel-fcd", "/panel-fcd/:path*", "/api/panel/:path*", "/consultoria", "/consultoria/:path*", "/api/consultoria/:path*"] };

const LIBRES = new Set(["/panel-fcd/entrar", "/api/panel/login", "/api/panel/sync", "/api/panel/cron", "/api/panel/diag", "/api/panel/informe", "/api/panel/estudio", "/api/panel/conversaciones"]);

export async function middleware(req: NextRequest) {
  const ruta = req.nextUrl.pathname;
  let res: NextResponse;
  // El panel de la consultoría comprueba su propia sesión en la página; aquí solo se añaden las cabeceras.
  const esConsultoria = ruta === "/consultoria" || ruta.startsWith("/consultoria/") || ruta.startsWith("/api/consultoria/");
  const sesion = esConsultoria || LIBRES.has(ruta) ? null : await leerSesion(req.cookies.get(COOKIE)?.value);
  // El equipo solo puede usar las API de sus áreas (la página carga solo los datos de esas áreas).
  if (sesion?.rol === "equipo" && ruta.startsWith("/api/panel/")) {
    const api = ruta.slice("/api/panel/".length).split("/")[0];
    const permitidas = API_AREAS[api] || [];
    if (!permitidas.includes("*") && !permitidas.some((a) => sesion.areas.includes(a))) {
      res = NextResponse.json({ error: "No tienes acceso a esta parte del panel." }, { status: 403 });
      res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    }
  }
  if (!esConsultoria && !LIBRES.has(ruta) && !sesion) {
    if (ruta.startsWith("/api/")) {
      res = NextResponse.json({ error: "No autorizado" }, { status: 401 });
    } else {
      const url = req.nextUrl.clone();
      url.pathname = "/panel-fcd/entrar";
      url.search = "";
      res = NextResponse.redirect(url);
    }
  } else {
    res = NextResponse.next();
  }
  res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
