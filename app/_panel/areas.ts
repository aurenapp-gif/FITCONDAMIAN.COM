// Áreas del panel que se pueden dar al equipo. Sin dependencias de servidor: lo usan el navegador y el middleware.

export type Area = { k: string; n: string; ayuda: string; datos?: boolean };

// "rellenar": solo cargan lo que hace falta para esa parte. "datos": ven los números del negocio.
export const AREAS: Area[] = [
  { k: "ofertas", n: "Ofertas clientas", ayuda: "Tracker de upsell: puntuar a las clientas cada semana." },
  { k: "agenda", n: "Agenda", ayuda: "Ver, agendar, reprogramar y cancelar llamadas; marcar si vinieron." },
  { k: "ventas", n: "Llamadas y ventas", ayuda: "Marcar resultados de llamadas y apuntar ventas (ve importes)." },
  { k: "tareas", n: "Tareas", ayuda: "Lista de tareas del día.", datos: true },
  { k: "resumen", n: "Resumen", ayuda: "Resumen del negocio.", datos: true },
  { k: "kpis", n: "KPIs diarios", ayuda: "Tabla de KPIs por día.", datos: true },
  { k: "recorrido", n: "Recorrido", ayuda: "Recorrido de cada persona.", datos: true },
  { k: "estudio", n: "Estudio y propuestas", ayuda: "Informe nocturno y competidores.", datos: true },
  { k: "embudo", n: "Embudo", ayuda: "Embudo de Instagram.", datos: true },
  { k: "captacion", n: "Captación", ayuda: "Seguidores y captación.", datos: true },
  { k: "anuncios", n: "Anuncios", ayuda: "Meta Ads (ve gasto).", datos: true },
  { k: "gastos", n: "Gastos y beneficio", ayuda: "Gastos y beneficio (ve dinero).", datos: true },
  { k: "contenido", n: "Contenido", ayuda: "Rendimiento de publicaciones.", datos: true },
  { k: "historias", n: "Historias", ayuda: "Rendimiento de historias.", datos: true },
  { k: "fuentes", n: "Orígenes y conexiones", ayuda: "Orígenes y estado de conexiones.", datos: true },
];
export const AREA_KEYS = AREAS.map((a) => a.k);

// Qué API puede usar cada área (las que no salen aquí son solo de la dueña).
export const API_AREAS: Record<string, string[]> = {
  ofertas: ["ofertas"],
  clientas: ["ofertas"],
  cita: ["agenda", "ventas"],
  resultados: ["agenda", "ventas"],
  "ventas-manuales": ["ventas"],
  "ventas-excluidas": ["ventas"],
  "valores-venta": ["ventas"],
  comisiones: ["ventas"],
  gastos: ["gastos"],
  tareas: ["tareas"],
  competidores: ["estudio"],
  "historia-img": ["historias"],
  actualizar: ["*"],
  logout: ["*"],
};
