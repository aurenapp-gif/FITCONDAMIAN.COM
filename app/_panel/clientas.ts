// Lista de clientas activas: aparecen solas cada semana en el tracker de Ofertas clientas.
import { guardar, leer } from "./store";

export type Clientas = { activas: string[]; actualizado?: string; autor?: string };

export function limpiarNombres(entrada: unknown): string[] {
  const lista = Array.isArray(entrada) ? entrada : String(entrada || "").split(/\r?\n/);
  const vistos = new Set<string>();
  return lista.map((n) => String(n).replace(/\s+/g, " ").trim().slice(0, 80)).filter((n) => {
    const k = n.toLowerCase();
    if (!n || vistos.has(k)) return false;
    vistos.add(k); return true;
  }).slice(0, 500);
}

export const leerClientas = () => leer<Clientas>("clientas", { activas: [] });
export async function guardarClientas(nombres: unknown, autor: string): Promise<Clientas> {
  const c: Clientas = { activas: limpiarNombres(nombres), actualizado: new Date().toISOString(), autor };
  await guardar("clientas", c);
  return c;
}
