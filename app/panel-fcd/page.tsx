import { ninjoListo } from "../_panel/ninjo";
import { ejecutar } from "../_panel/sincronizar";
import { almacenListo, leer } from "../_panel/store";
import { hotmartListo, stripeListo } from "../_panel/ventas";
import { metaListo } from "../_panel/meta";
import PanelClient, { type Datos } from "./PanelClient";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 60;

const VIEJO_MIN = 30; // al abrir, si los datos tienen más de 30 minutos, se refrescan solos

export default async function Panel() {
  const listo = almacenListo();
  const conNinjo = ninjoListo();
  if (listo && conNinjo) {
    const meta = await leer<Record<string, string>>("meta", {});
    const edad = meta.agendas ? (Date.now() - new Date(meta.agendas).getTime()) / 60000 : Infinity;
    if (edad > VIEJO_MIN) {
      await Promise.race([ejecutar("apertura", false).catch(() => null), new Promise((r) => setTimeout(r, 12000))]);
    }
  }
  const [embudo, contenido, seguidores, agendas, perfil, publicaciones, origenes, resultados, meta, registro, control, ventas, ventasManuales, anuncios, instagram, estudios, competidores, valoresVenta, gastos, ventasExcluidas, comisiones, tareasHechas, recorridos, creativos, historias] = await Promise.all([
    leer<Datos["embudo"]>("embudo", {}),
    leer<Datos["contenido"]>("contenido", {}),
    leer<Datos["seguidores"]>("seguidores", {}),
    leer<Datos["agendas"]>("agendas", []),
    leer<Datos["perfil"]>("perfil", null),
    leer<Datos["publicaciones"]>("publicaciones", []),
    leer<Datos["origenes"]>("origenes", {}),
    leer<Datos["resultados"]>("resultados", {}),
    leer<Datos["meta"]>("meta", {}),
    leer<{ ok?: boolean; error?: string; fin?: string; via?: string }[]>("registro", []),
    leer<Datos["control"]>("control", null),
    leer<Datos["ventas"]>("ventas", []),
    leer<Datos["ventasManuales"]>("ventas_manuales", []),
    leer<Datos["anuncios"]>("anuncios", null),
    leer<Datos["instagram"]>("instagram", null),
    leer<Datos["estudios"]>("estudios", []),
    leer<Datos["competidores"]>("competidores", []),
    leer<Datos["valoresVenta"]>("valores_venta", {}),
    leer<Datos["gastos"]>("gastos", []),
    leer<Datos["ventasExcluidas"]>("ventas_excluidas", {}),
    leer<Datos["comisiones"]>("comisiones", {}),
    leer<Datos["tareasHechas"]>("tareas_hechas", {}),
    leer<Datos["recorridos"]>("recorridos", {}),
    leer<Datos["creativos"]>("creativos", {}),
    leer<Datos["historias"]>("historias", {}),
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
      conexiones={{ ninjo: conNinjo, ultimoError: ultimo && !ultimo.ok ? ultimo.error || "error" : null, meta: metaListo(), stripe: stripeListo(), hotmart: hotmartListo() }}
      datos={{ embudo, contenido, seguidores, agendas, perfil, publicaciones, origenes, resultados, meta, control, ventas, ventasManuales, anuncios, instagram, estudios, competidores, valoresVenta, gastos, ventasExcluidas, comisiones, tareasHechas, recorridos, creativos, historias }}
    />
  );
}
