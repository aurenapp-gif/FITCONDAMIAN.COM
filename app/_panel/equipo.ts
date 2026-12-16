// Personas del equipo con acceso al panel: correo, contraseña propia (PBKDF2) y las áreas que pueden ver.
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AREA_KEYS } from "./areas";
import { COOKIE, leerSesion, type Sesion } from "./auth";
import { guardar, leer } from "./store";

export type Miembro = { email: string; nombre: string; areas: string[]; activo: boolean; v: number; clave: string; creado: string; ultimoAcceso?: string };
export type MiembroPublico = Omit<Miembro, "clave">;

const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");
const deHex = (h: string): Uint8Array<ArrayBuffer> => Uint8Array.from(h.match(/../g) || [], (x) => parseInt(x, 16));
const ITER = 120000;

async function derivar(clave: string, sal: Uint8Array<ArrayBuffer>, iter: number): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(clave), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iter }, k, 256));
}
export async function cifrarClave(clave: string): Promise<string> {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${hex(sal)}$${await derivar(clave, sal, ITER)}`;
}
export async function claveCorrecta(clave: string, guardada: string): Promise<boolean> {
  const [tipo, iter, sal, hash] = guardada.split("$");
  if (tipo !== "pbkdf2" || !hash) return false;
  const h = await derivar(clave, deHex(sal), Number(iter));
  let r = h.length ^ hash.length;
  for (let i = 0; i < Math.min(h.length, hash.length); i++) r |= h.charCodeAt(i) ^ hash.charCodeAt(i);
  return r === 0;
}
// Contraseña fácil de dictar: 3 bloques de 4 letras y números sin caracteres que se confundan.
export function claveNueva(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const b = crypto.getRandomValues(new Uint8Array(12));
  const t = Array.from(b, (x) => abc[x % abc.length]).join("");
  return `${t.slice(0, 4)}-${t.slice(4, 8)}-${t.slice(8)}`;
}

export const normalizarEmail = (e: unknown) => String(e || "").trim().toLowerCase().slice(0, 120);
export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const limpiarAreas = (a: unknown) => (Array.isArray(a) ? Array.from(new Set(a.map(String).filter((x) => AREA_KEYS.includes(x)))) : []);

export const leerEquipo = () => leer<Miembro[]>("equipo", []);
export const guardarEquipo = (e: Miembro[]) => guardar("equipo", e);
export const publico = ({ clave: _c, ...m }: Miembro): MiembroPublico => m;

// Sesión actual comprobada contra la lista del equipo (si se quita el acceso o se cambian las áreas, deja de valer).
export async function sesionActual(): Promise<(Sesion & { nombre?: string }) | null> {
  const s = await leerSesion(cookies().get(COOKIE)?.value);
  if (!s || s.rol === "duena") return s;
  const m = (await leerEquipo()).find((x) => x.email === s.email);
  if (!m || !m.activo || m.v !== s.v) return null;
  return { ...s, areas: m.areas, nombre: m.nombre };
}

// Para las API que puede usar el equipo: null si se puede seguir; si no, la respuesta de error.
export async function soloVigente(): Promise<NextResponse | null> {
  const s = await sesionActual();
  return s ? null : NextResponse.json({ error: "Tu acceso ha cambiado o ha caducado. Vuelve a entrar." }, { status: 401 });
}
// Quién hace el cambio (para apuntarlo).
export async function quien(): Promise<string> {
  const s = await sesionActual();
  return !s ? "" : s.rol === "duena" ? "Admin" : s.nombre || s.email;
}
