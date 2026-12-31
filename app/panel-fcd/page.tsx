import { ninjoListo } from "../_panel/ninjo";
import { ejecutar } from "../_panel/sincronizar";
import { almacenListo, leer } from "../_panel/store";
import { hotmartListo, stripeListo, whopListo } from "../_panel/ventas";
import { metaListo } from "../_panel/meta";
import { redirect } from "next/navigation";
import { AREAS } from "../_panel/areas";
import { sesionActual } from "../_panel/equipo";
import PanelClient, { type Datos } from "./PanelClient";

// Datos que necesita cada área "para rellenar" (las de datos del negocio cargan todo).
const DATOS_AREA: Record<string, string[]> = {
  ofertas: ["ofertas", "clientas"],
  agenda: ["agendas", "resultados", "bloqueos"],
  ventas: ["agendas", "resultados", "ventas", "ventasManuales", "valoresVenta", "comisiones", "ventasExcluidas"],
};

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

const VIEJO_MIN = 30; // al abrir, si los datos tienen más de 30 minutos, se refrescan solos

export default async function Panel() {
  const sesion = await sesionActual();
  if (!sesion) redirect("/api/panel/logout");
  const esEquipo = sesion.rol === "equipo";
  const areas = esEquipo ? sesion.areas : AREAS.map((a) => a.k);
  const todo = !esEquipo || areas.some((k) => AREAS.find((a) => a.k === k)?.datos);
  const necesarios = new Set(["meta", "perfil", ...areas.flatMap((k) => DATOS_AREA[k] || [])]);
  // Lee un dato solo si esta persona lo necesita; si no, va vacío.
  const L = <T,>(clave: string, tipo: Parameters<typeof leer>[0], vacio: T): Promise<T> => (todo || necesarios.has(clave) ? leer<T>(tipo, vacio) : Promise.resolve(vacio));
  const listo = almacenListo();
  const conNinjo = ninjoListo();
  if (listo) {
    const meta = await leer<Record<string, string>>("meta", {});
    const edad = meta.perfil ? (Date.now() - new Date(meta.perfil).getTime()) / 60000 : Infinity;
    if (edad > VIEJO_MIN) {
      await Promise.race([ejecutar("apertura", false).catch(() => null), new Promise((r) => setTimeout(r, 12000))]);
    }
  }
  const [embudo, contenido, seguidores, agendas, perfil, publicaciones, origenes, resultados, meta, registro, control, ventas, ventasManuales, anuncios, instagram, estudios, competidores, valoresVenta, gastos, ventasExcluidas, comisiones, tareasHechas, recorridos, creativos, historias, ofertas, clientas, bloqueos, plantillas, informeConsultor, agendasOrigen] = await Promise.all([
    L<Datos["embudo"]>("embudo", "embudo", {}),
    L<Datos["contenido"]>("contenido", "contenido", {}),
    L<Datos["seguidores"]>("seguidores", "seguidores", {}),
    L<Datos["agendas"]>("agendas", "agendas", []),
    L<Datos["perfil"]>("perfil", "perfil", null),
    L<Datos["publicaciones"]>("publicaciones", "publicaciones", []),
    L<Datos["origenes"]>("origenes", "origenes", {}),
    L<Datos["resultados"]>("resultados", "resultados", {}),
    L<Datos["meta"]>("meta", "meta", {}),
    L<{ ok?: boolean; error?: string; fin?: string; via?: string }[]>("registro", "registro", []),
    L<Datos["control"]>("control", "control", null),
    L<Datos["ventas"]>("ventas", "ventas", []),
    L<Datos["ventasManuales"]>("ventasManuales", "ventas_manuales", []),
    L<Datos["anuncios"]>("anuncios", "anuncios", null),
    L<Datos["instagram"]>("instagram", "instagram", null),
    L<Datos["estudios"]>("estudios", "estudios", []),
    L<Datos["competidores"]>("competidores", "competidores", []),
    L<Datos["valoresVenta"]>("valoresVenta", "valores_venta", {}),
    L<Datos["gastos"]>("gastos", "gastos", []),
    L<Datos["ventasExcluidas"]>("ventasExcluidas", "ventas_excluidas", {}),
    L<Datos["comisiones"]>("comisiones", "comisiones", {}),
    L<Datos["tareasHechas"]>("tareasHechas", "tareas_hechas", {}),
    L<Datos["recorridos"]>("recorridos", "recorridos", {}),
    L<Datos["creativos"]>("creativos", "creativos", {}),
    L<Datos["historias"]>("historias", "historias", {}),
    L<Datos["ofertas"]>("ofertas", "ofertas", {}),
    L<Datos["clientas"]>("clientas", "clientas", { activas: [] }),
    L<NonNullable<Datos["bloqueos"]>>("bloqueos", "bloqueos", []),
    L<Datos["plantillas"]>("plantillas", "plantillas", null),
    esEquipo ? Promise.resolve({}) : leer<NonNullable<Datos["informeConsultor"]>>("informe_consultor", {}),
    esEquipo ? Promise.resolve(null) : leer<Datos["agendasOrigen"]>("agendas_origen", null),
  ]);
  // Los anuncios de hace más de 120 días se agrupan por día y campaña para no cargar el navegador con miles de filas.
  if (anuncios?.filas?.length) {
    const corte = new Date(Date.now() - 120 * 864e5).toISOString().slice(0, 10);
    const viejas = new Map<string, NonNullable<typeof anuncios.filas>[number]>();
    const recientes = anuncios.filas.filter((f) => {
      if (f.fecha >= corte) return true;
      const k = `${f.fecha}|${f.campana}`; const g = viejas.get(k);
      if (!g) viejas.set(k, { ...f, anuncio: "(varios anuncios)", anuncio_id: `camp:${f.campana}`, conjunto: "" });
      else { g.gasto += f.gasto; g.impresiones += f.impresiones; g.alcance += f.alcance; g.clics += f.clics; g.conversaciones += f.conversaciones; g.seguidores += f.seguidores; g.visitas_perfil += f.visitas_perfil; }
      return false;
    });
    anuncios.filas = [...Array.from(viejas.values()), ...recientes];
  }
  const ultimo = registro[0] || null;
  return (
    <PanelClient
      almacen={listo}
      conexiones={{ ninjo: conNinjo, ultimoError: !esEquipo && ultimo && !ultimo.ok ? ultimo.error || "error" : null, meta: metaListo(), stripe: stripeListo(), hotmart: hotmartListo(), whop: whopListo() }}
      datos={{ embudo, contenido, seguidores, agendas, perfil, publicaciones, origenes, resultados, meta, control, ventas, ventasManuales, anuncios, instagram, estudios, competidores, valoresVenta, gastos, ventasExcluidas, comisiones, tareasHechas, recorridos, creativos, historias, ofertas, clientas, bloqueos, plantillas, informeConsultor, agendasOrigen }}
      usuario={esEquipo ? { rol: "equipo", nombre: sesion.nombre || sesion.email, email: sesion.email, areas } : { rol: "duena", nombre: "Admin", email: "", areas }}
    />
  );
}
