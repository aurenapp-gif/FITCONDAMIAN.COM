// Panel para la consultoría: acceso con su propia contraseña y datos SIN dinero.
// Aquí se calculan en el servidor solo recuentos y tasas; ni importes, ni gastos, ni nombres, ni usuarios salen de aquí.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { leer } from "./store";

export const COOKIE_CONSUL = "fcd_consul";
const DURACION_S = 60 * 60 * 24 * 30;
export type AccesoConsultoria = { salt: string; hash: string; creado: string } | null;

export const hashClave = (clave: string, salt = randomBytes(16).toString("hex")) => ({ salt, hash: scryptSync(clave, salt, 32).toString("hex") });
export function claveCorrecta(clave: string, acc: AccesoConsultoria): boolean {
  if (!acc) return false;
  const h = Buffer.from(scryptSync(clave, acc.salt, 32).toString("hex"));
  const g = Buffer.from(acc.hash);
  return h.length === g.length && timingSafeEqual(h, g);
}
// La sesión se firma con la contraseña principal y el hash actual: cambiar o desactivar la clave cierra todas las sesiones.
const secreto = (acc: AccesoConsultoria) => (acc ? `consul::${process.env.PANEL_PASSWORD || ""}::${acc.hash}` : "");
export function crearSesionConsul(acc: AccesoConsultoria): string | null {
  if (!acc || !process.env.PANEL_PASSWORD) return null;
  const exp = Math.floor(Date.now() / 1000) + DURACION_S;
  return `${exp}.${createHmac("sha256", secreto(acc)).update(String(exp)).digest("hex")}`;
}
export function sesionConsulValida(valor: string | undefined, acc: AccesoConsultoria): boolean {
  if (!valor || !acc || !process.env.PANEL_PASSWORD) return false;
  const [exp, sig] = valor.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  const esperado = Buffer.from(createHmac("sha256", secreto(acc)).update(exp).digest("hex"));
  const dado = Buffer.from(sig);
  return esperado.length === dado.length && timingSafeEqual(esperado, dado);
}
export const leerAcceso = () => leer<AccesoConsultoria>("consultoria", null);

// ---------- Datos sin dinero ----------
const ORIGENES = ["bienvenida", "saludo", "historia", "leadmagnet", "comentario", "palabra", "mensaje"];
const COBRADAS = new Set(["APPROVED", "COMPLETE", "PAID"]);
export type DiaConsul = { fecha: string; seguidoras: number; ap_b: number; ap_b_resp: number; ap_s: number; ap_s_resp: number } & Record<string, number | string>;
export type LlamadaConsul = { dia: string; reservada: string; estado: string; pasada: boolean; asistio: string; vendido: string; setter: boolean; motivo?: string };
export type DatosConsul = { actualizado: string | null; dias: DiaConsul[]; llamadas: LlamadaConsul[] };

export async function datosConsultoria(): Promise<DatosConsul> {
  const [embudo, agendas, resultados, ventas, manuales, instagram, meta, excluidas] = await Promise.all([
    leer<Record<string, Record<string, unknown> & { fecha: string }>>("embudo", {}),
    leer<{ id: string; fecha: string; reservada: string; estado: string; setter: string; email?: string }[]>("agendas", []),
    leer<Record<string, { asistio?: string; vendido?: string; motivo?: string }>>("resultados", {}),
    leer<{ id: string; fecha: string; estado: string; email: string; agendaId?: string }[]>("ventas", []),
    leer<{ id: string; fecha: string; estado: string; email: string; agendaId?: string }[]>("ventas_manuales", []),
    leer<{ seguidores_dia?: Record<string, number> }>("instagram", {}),
    leer<Record<string, string>>("meta", {}),
    leer<Record<string, unknown>>("ventas_excluidas", {}),
  ]);
  const n = (v: unknown) => Number(v) || 0;
  const dias: DiaConsul[] = Object.values(embudo).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).map((d) => {
    const o: DiaConsul = { fecha: d.fecha, seguidoras: n(instagram.seguidores_dia?.[d.fecha]), ap_b: n(d.ap_b), ap_b_resp: n(d.ap_b_resp), ap_s: n(d.ap_s), ap_s_resp: n(d.ap_s_resp) };
    ORIGENES.forEach((or) => ["entran", "conversan", "final", "datos"].forEach((k) => { o[`${or}_${k}`] = n(d[`${or}_${k}`]); }));
    return o;
  });
  // Ventas solo para saber SI una llamada acabó en compra (nunca el importe).
  const cobradas = [...ventas, ...manuales].filter((v) => COBRADAS.has(String(v.estado).toUpperCase()) && !excluidas[v.id]);
  const ahora = Date.now();
  const llamadas: LlamadaConsul[] = agendas.map((a) => {
    const r = resultados[a.id] || {};
    const t = new Date(a.fecha).getTime();
    const em = String(a.email || "").toLowerCase();
    const venta = cobradas.some((v) => v.agendaId === a.id || (em && v.email === em && new Date(v.fecha).getTime() >= t - 2 * 864e5 && new Date(v.fecha).getTime() <= t + 30 * 864e5));
    const asistio = r.asistio || (venta ? "si" : a.estado === "SHOWED" ? "si" : a.estado === "NO_SHOW" ? "no" : "");
    const vendido = asistio === "si" ? r.vendido || (venta ? "si" : "") : "";
    return { dia: String(a.fecha).slice(0, 10), reservada: String(a.reservada).slice(0, 10), estado: a.estado, pasada: t < ahora, asistio, vendido, setter: a.setter === "sí", motivo: r.motivo };
  });
  return { actualizado: meta.embudo || meta.agendas || null, dias, llamadas };
}
