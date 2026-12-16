// Sesión del panel privado: una cookie firmada con HMAC (Web Crypto, vale para middleware y rutas).
// Variables de entorno: PANEL_PASSWORD (contraseña de acceso). Opcional: PANEL_SYNC_TOKEN, clave aparte para
// la sincronización; si no existe, la sincronización usa la misma contraseña.

export const COOKIE = "fcd_panel";
export const DURACION_S = 60 * 60 * 24 * 30; // 30 días

const enc = new TextEncoder();

function secreto(): string | null {
  const p = process.env.PANEL_PASSWORD;
  if (!p) return null;
  // Cambiar la contraseña invalida todas las sesiones abiertas.
  return `fcd-panel::${p}::${process.env.PANEL_SYNC_TOKEN || ""}`;
}

async function firmar(texto: string, clave: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(clave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(texto));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function iguales(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function crearSesion(): Promise<string | null> {
  const s = secreto();
  if (!s) return null;
  const exp = Math.floor(Date.now() / 1000) + DURACION_S;
  return `${exp}.${await firmar(String(exp), s)}`;
}

// Sesiones del equipo: "e1.<caduca>.<datos en base64url>.<firma>". Los datos llevan el correo, las áreas y la versión del usuario.
export const DURACION_EQUIPO_S = 60 * 60 * 24 * 7; // 7 días
export type Sesion = { rol: "duena" } | { rol: "equipo"; email: string; areas: string[]; v: number };

const b64 = (t: string) => btoa(String.fromCharCode(...Array.from(enc.encode(t)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64 = (t: string) => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));

export async function crearSesionEquipo(email: string, areas: string[], v: number): Promise<string | null> {
  const s = secreto();
  if (!s) return null;
  const exp = Math.floor(Date.now() / 1000) + DURACION_EQUIPO_S;
  const base = `e1.${exp}.${b64(JSON.stringify({ e: email, a: areas, v }))}`;
  return `${base}.${await firmar(base, s)}`;
}

export async function leerSesion(valor: string | undefined): Promise<Sesion | null> {
  const s = secreto();
  if (!s || !valor) return null;
  const partes = valor.split(".");
  if (partes[0] === "e1" && partes.length === 4) {
    const [, exp, datos, sig] = partes;
    if (!/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return null;
    if (!iguales(sig, await firmar(`e1.${exp}.${datos}`, s))) return null;
    try {
      const d = JSON.parse(deB64(datos)) as { e?: string; a?: string[]; v?: number };
      if (!d.e || !Array.isArray(d.a)) return null;
      return { rol: "equipo", email: d.e, areas: d.a, v: Number(d.v) || 0 };
    } catch { return null; }
  }
  const [exp, sig] = partes;
  if (partes.length !== 2 || !exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return null;
  return iguales(sig, await firmar(exp, s)) ? { rol: "duena" } : null;
}

export async function sesionValida(valor: string | undefined): Promise<boolean> {
  return (await leerSesion(valor)) !== null;
}

export function contrasenaCorrecta(intento: string): boolean {
  const p = process.env.PANEL_PASSWORD;
  return Boolean(p) && iguales(intento, p as string);
}

export function tokenSyncCorrecto(cabecera: string | null): boolean {
  const t = process.env.PANEL_SYNC_TOKEN || process.env.PANEL_PASSWORD;
  if (!t || !cabecera) return false;
  const m = cabecera.match(/^Bearer\s+(.+)$/i);
  return Boolean(m) && iguales(m![1].trim(), t);
}

// Clave de las tareas programadas (CRON_SECRET): en "Authorization: Bearer" (como la manda Vercel) o en "x-cron-secret".
export function cronCorrecto(req: Request): boolean {
  const t = process.env.CRON_SECRET;
  if (!t) return false;
  return iguales(req.headers.get("authorization") || "", `Bearer ${t}`) || iguales(req.headers.get("x-cron-secret") || "", t);
}

// Clave del analista nocturno: derivada de CRON_SECRET y válida solo para leer el informe y guardar estudios.
export async function tokenEstudio(): Promise<string | null> {
  const t = process.env.CRON_SECRET;
  return t ? (await firmar("estudio-v1", t)).slice(0, 40) : null;
}
export async function estudioCorrecto(req: Request): Promise<boolean> {
  const t = await tokenEstudio();
  return Boolean(t) && iguales(req.headers.get("x-estudio-token") || "", t as string);
}
