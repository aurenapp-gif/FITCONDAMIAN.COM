"use client";

import InformeConsultor, { type AutoInforme, type MesGuardado } from "./InformeConsultor";
import { AREAS } from "../_panel/areas";
import { Fragment, useEffect, useMemo, useState } from "react";

// ---------- Tipos de los datos guardados ----------
type Origen = "bienvenida" | "saludo" | "historia" | "leadmagnet" | "comentario" | "palabra" | "mensaje";
type DetPerdida = { estado: Record<string, number>; turnos: Record<string, number>; cat: Record<string, number>; ej: Record<string, string[]> };
type PerdidasDia = { p1_franja: Record<string, number>; p1_perdidas_franja: Record<string, number>; p1_seguimiento: number; p1_sin_seguimiento: number; p2: DetPerdida; p3: DetPerdida; sin_contestar: { u: string; c: string; ult: string; h: number }[]; datos: { u: string; c: string }[] };
type DiaEmbudo = { fecha: string; ids?: Partial<Record<Origen, string[]>>; pd?: Partial<Record<Origen, PerdidasDia>> } & Record<string, unknown>;
type Bloqueo = { id: string; inicio: string; fin: string; titulo: string; calendario: string; origen: string };
type Agenda = { id: string; contacto: string; fecha: string; reservada: string; estado: string; nombre: string; instagram: string; telefono: string; setter: string; email?: string; ghl?: string };
// Citas que se pueden cambiar en GoHighLevel desde el panel (las antiguas de Ninjo, no).
const enGHL = (a: Agenda) => Boolean(a.ghl) || /^[A-Za-z0-9]{12,40}$/.test(a.id);
type Venta = { id: string; fuente: "hotmart" | "stripe" | "whop" | "manual"; fecha: string; estado: string; importe: number; neto?: number; comision?: number; moneda: string; producto: string; email: string; nombre: string; metodo?: string; agendaId?: string; nota?: string };
const COBRADAS = new Set(["APPROVED", "COMPLETE", "PAID"]);
type Resultado = { asistio: "" | "si" | "no"; vendido: "" | "si" | "no"; importe: number | null; motivo?: string; nota?: string };
// Motivos de cada resultado de llamada. Los que empiezan por «No cualifica» cuentan como llamadas que no debieron agendarse.
const MOTIVOS_NO = ["No cualifica: no puede pagarlo", "No cualifica: no tiene el problema / no es su perfil", "No cualifica: no tiene tiempo ni compromiso", "Tiene que pensarlo", "Tiene que consultarlo (pareja, familia)", "Precio: no le encaja el pago", "No es buen momento", "Desconfianza / ya probó otras cosas", "Se va con otra opción", "Otro"];
const MOTIVOS_SI = ["Encaja con sus turnos / su horario", "Confianza en el método o en los casos", "Urgencia (salud, evento, momento vital)", "Facilidades de pago / financiación", "Le cuadró el precio", "Recomendación de otra clienta", "Otro"];
const MOTIVOS_NOVINO = ["Se olvidó", "Avisó y reagendó", "No contesta", "Ya no le interesa", "Otro"];
const motivosPara = (l: { asistio: string; vendido: string }) => (l.vendido === "si" ? MOTIVOS_SI : l.vendido === "no" ? MOTIVOS_NO : l.asistio === "no" ? MOTIVOS_NOVINO : null);
type Publicacion = { id?: string; codigo: string; fecha: string; tipo: string; texto: string; enlace: string; likes: number; comentarios: number };
type FilaContenido = { post: string; fecha: string; entran: number; conversan: number; final: number; datos: number; ids?: string[] };
type FilaOrigen = { origen: string; conversaciones: number; agendas: number };
type FilaAnuncio = { fecha: string; campana: string; conjunto: string; anuncio: string; anuncio_id: string; gasto: number; impresiones: number; alcance: number; clics: number; conversaciones: number; seguidores: number; visitas_perfil: number; objetivo?: string };
type ItemEstudio = { titulo: string; etiqueta?: string; texto?: string; bloque?: string; medir?: string };
type Estudio = { id: string; fecha: string; titular: string; cuello?: { paso?: string; tasa?: number | null; objetivo?: number | null; detalle?: string }; secciones: { id?: string; titulo: string; intro?: string; items: ItemEstudio[] }[]; fuentes?: string[] };
type DatosInstagram = { seguidores_dia?: Record<string, number>; altas_dia?: Record<string, number>; bajas_dia?: Record<string, number>; medios?: Record<string, Record<string, number>>; leido?: string };

// Tracker de upsell: una fila por clienta y semana, 6 criterios Sí/No.
type Oferta = { id: string; clienta: string; fecha: string; c: string[]; notas?: string; autor?: string; actualizado?: string; virtual?: boolean };
const CRITERIOS_OFERTA: [string, string][] = [
  ["Resultado tangible reciente", "Ha bajado peso/medidas o ganado fuerza en las últimas 2-4 semanas (tendencia, no solo el dato absoluto)."],
  ["Hito alcanzado", "Ha cumplido un objetivo parcial: peso meta, un PR, una prenda que ya le entra, fin de una fase del programa."],
  ["Señal emocional espontánea", "Te ha escrito sin que lo pidas algo como «estoy súper contenta», un audio o mensaje eufórico, en los últimos 7 días."],
  ["Adherencia alta", "Ha cumplido entrenamientos, check-ins y fotos casi al 100% en las últimas 1-2 semanas."],
  ["Curiosidad sobre «qué sigue»", "Ha preguntado algo tipo «¿y ahora qué hago?» o «¿hay algo más avanzado?»."],
  ["Sin fricción reciente", "No está en medio de una lesión, un bajón, una meseta sin resolver o una queja sin contestar."],
];
const puntosOferta = (o: Oferta) => o.c.filter((v) => v === "si").length;
const estadoOferta = (p: number): [string, Tono] => (p >= 4 ? ["🔥 Lanzar oferta", "ok"] : p >= 2 ? ["Esperar / reforzar", "warn"] : ["No lanzar", "neutro"]);
export type Usuario = { rol: "duena" | "equipo"; nombre: string; email: string; areas: string[] };
type MiembroEquipo = { email: string; nombre: string; areas: string[]; activo: boolean; creado: string; ultimoAcceso?: string };

export type Datos = {
  embudo: Record<string, DiaEmbudo>;
  contenido: Record<string, FilaContenido>;
  seguidores: Record<string, { fecha: string; seguidores: number }>;
  agendas: Agenda[];
  perfil: { cuenta?: string; seguidores: number; publicaciones?: number } | null;
  publicaciones: Publicacion[];
  origenes: Record<string, FilaOrigen[]>;
  resultados: Record<string, Resultado>;
  meta: Record<string, string>;
  control: { manuales_ninjo?: Record<string, number>; leido?: string } | null;
  ventas: Venta[];
  ventasManuales: Venta[];
  anuncios: { desde?: string; hasta?: string; filas?: FilaAnuncio[] } | null;
  instagram: DatosInstagram | null;
  estudios: Estudio[];
  competidores: string[];
  valoresVenta: Record<string, number>;
  gastos: Gasto[];
  ventasExcluidas: Record<string, { fecha: string; motivo?: string }>;
  comisiones: Record<string, number>;
  tareasHechas: Record<string, string>;
  recorridos: Record<string, { u: string; origen: string; entrada: string; respondio?: string; ultimo: string; post?: string; n: number; final?: boolean; datos?: boolean;
    dolor?: string; objetivo?: string; resumen?: string; interes?: string; dice?: string; tema?: string; temaFuente?: string }>;
  creativos: { anuncios?: Record<string, { titulo?: string; texto?: string }> };
  historias: Record<string, HistoriaIG>;
  ofertas: Record<string, Oferta>;
  clientas: { activas: string[]; actualizado?: string; autor?: string };
  bloqueos?: Bloqueo[];
  informeConsultor?: Record<string, MesGuardado>;
  agendasOrigen?: { origen: Record<string, string>; calculado?: string } | null;
  plantillas?: { plantillas: { id: string; tipo: string; texto: string; desde: string; hasta: string }[]; filas: { p: string; d: string; e: number; r: number; o: number; x: number; a: number; v: number }[]; calculado?: string } | null;
};
type HistoriaIG = { id: string; fecha: string; tipo: string; enlace?: string; texto?: string; m: Record<string, number>; nav?: Record<string, number>; img?: boolean; leida: string; lecturas: number };
// Temas de contenido (los mismos que usa el servidor para clasificar lo que dice cada persona).
const TEMAS_CONTENIDO: [string, RegExp][] = [
  ["Turnos", /turno|noche|rotativ|cuadrante|horario/], ["Cansancio y energía", /cansad|energia|agotad|sin fuerza/],
  ["Inflamación y barriga", /hinchad|inflam|barriga|tripa|embarazada/], ["Brazos y flacidez", /brazo|flacidez|colgante/], ["Espalda", /espalda/],
  ["Mamá / madres", /\bmama\b|madre|mi madre|hijos?\b/], ["Recetas y comida", /receta|kebab|mcdonald|comida rapida|cena|recetas/],
  ["Ropa y verse bien", /ropa|pantalon|vaquer|talla/], ["Constancia y lunes", /bucle|lunes|empiezo|motivad|constan/], ["Gimnasio y rutina", /gimnasio|\bgym\b|verguenza|rutina/],
];
const temaDeTexto = (t: string) => { const n = String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); return TEMAS_CONTENIDO.find(([, re]) => re.test(n))?.[0] || null; };
// Métodos de cobro manual y comisión por defecto (%) cuando no se apunta lo que llega neto.
const METODOS_COBRO: [string, number][] = [["Transferencia", 0], ["Bizum", 0], ["Efectivo", 0], ["Sequra", 20.97], ["PayPal", 3.4], ["Tarjeta (TPV)", 1.5], ["Otro", 0]];
type Gasto = { id: string; concepto: string; categoria: string; importe: number; tipo: "mensual" | "puntual"; fecha?: string; desde?: string; hasta?: string; captacion: boolean; nota?: string };
const CATEGORIAS_GASTO: [string, boolean][] = [
  ["Marketing / agencia", true], ["Consultoría / mentoría", true], ["Equipo de ventas (setter, closer)", true], ["Publicidad (otras plataformas)", true],
  ["Contenido (grabación, edición)", true], ["Herramientas y software", false], ["Equipo y salarios", false], ["Otros", false],
];
export type Conexiones = { ninjo: boolean; ultimoError: string | null; meta: boolean; stripe: boolean; hotmart?: boolean; whop?: boolean };

const ORIGENES: [Origen, string][] = [
  ["bienvenida", "Bienvenidas (seguidoras nuevas)"],
  ["saludo", "Mensajes a seguidoras existentes"],
  ["historia", "Reaccionan a una historia"],
  ["leadmagnet", "Lead magnet en publicación"],
  ["palabra", "Escriben una palabra clave (QUIERO…)"],
  ["comentario", "Otros comentarios"],
  ["mensaje", "Nos escriben ellas"],
];
const COLOR_ORIGEN: Record<Origen, string> = { bienvenida: "#343337", saludo: "#b58fd6", historia: "#5aa6c8", leadmagnet: "#e77fc5", palabra: "#2f8f5b", comentario: "#f2b8dc", mensaje: "#d9a441" };
const PERIODOS: (number | "mes")[] = ["mes", 7, 14, 30, 90, 120, 180, 360];

// Columnas de la hoja de KPIs (mismo orden que «KPIs Funnel Instagram»). Los % y costes se calculan sobre las sumas.
type K = Record<string, number>;
const kDiv = (a: number, b: number) => (b > 0 ? a / b : null);
const kPct = (a: number, b: number) => { const r = kDiv(a, b); return r == null ? "—" : `${Math.round(r * 100)}%`; };
const kEur = (n: number | null) => (n == null || !n ? "—" : `${n.toLocaleString("es-ES", { minimumFractionDigits: n < 100 ? 2 : 0, maximumFractionDigits: n < 100 ? 2 : 0 })} €`);
const kInt = (n: number | undefined) => (n ? Math.round(n).toLocaleString("es-ES") : "0");
type ColKpi = { grupo: string; titulo: string; ayuda: string; n: (x: K) => number | null; tipo: "eur" | "int" | "pct"; ratio?: boolean; extra?: (x: K) => string; soloPanel?: boolean };
const COLUMNAS_KPI: ColKpi[] = [
  { grupo: "Tráfico", titulo: "Ads tráfico", tipo: "eur", n: (x) => x.adsTrafico || 0, ayuda: "Gasto en Meta Ads de campañas de seguidores/tráfico (todo lo que no es de mensajes)." },
  { grupo: "Tráfico", titulo: "Nuevos seguidores", tipo: "int", n: (x) => (x.nuevos == null ? null : x.nuevos), extra: (x) => (x.nuevos != null && x.bajas != null ? ` (${x.nuevos - x.bajas >= 0 ? "+" : "−"}${Math.abs(Math.round(x.nuevos - x.bajas)).toLocaleString("es-ES")})` : ""), ayuda: "Altas de seguidores que da Instagram ese día. Entre paréntesis, el neto tras restar los que dejan de seguir." },
  { grupo: "Tráfico", titulo: "CPS", tipo: "eur", ratio: true, n: (x) => kDiv(x.adsTrafico || 0, x.nuevos || 0), ayuda: "Coste por seguidor: Ads tráfico ÷ nuevos seguidores." },
  { grupo: "Tráfico", titulo: "DM ads", tipo: "eur", n: (x) => x.adsDM || 0, ayuda: "Gasto en campañas de mensajes (objetivo mensajes o con conversaciones iniciadas)." },
  { grupo: "Mensajes", titulo: "Mensajes inbound", tipo: "int", n: (x) => x.inbound || 0, ayuda: "Personas que nos escriben primero por privado (sin palabra clave)." },
  { grupo: "Mensajes", titulo: "Costo por DM", tipo: "eur", ratio: true, n: (x) => kDiv(x.adsDM || 0, x.inbound || 0), ayuda: "DM ads ÷ mensajes inbound." },
  { grupo: "Mensajes", titulo: "Mensajes automáticos", tipo: "int", n: (x) => x.auto || 0, ayuda: "Lo que en Manychat sería la automatización: palabra clave por privado (QUIERO…) + comentarios de lead magnet." },
  { grupo: "Mensajes", titulo: "Aperturas enviadas", tipo: "int", soloPanel: true, n: (x) => x.aperturas || 0, ayuda: "Bienvenidas, mensajes a seguidoras y respuestas a historias que enviamos nosotros." },
  { grupo: "Appointment setting", titulo: "Conversaciones", tipo: "int", n: (x) => (x.conEventos ? x.conv || 0 : null), ayuda: "Personas con las que empieza una conversación de ida y vuelta ese día (responden a un mensaje nuestro). Cada persona cuenta una vez, el día que ocurre." },
  { grupo: "Appointment setting", titulo: "Ofertas hechas", tipo: "int", n: (x) => (x.conEventos ? x.ofertas || 0 : null), ayuda: "Primera propuesta de llamada a cada persona (la asesoría, pedir correo y teléfono para la invitación, o día y hora). Se lee del texto de los mensajes, el día que se envía." },
  { grupo: "Appointment setting", titulo: "LL agendadas", tipo: "int", n: (x) => x.agendadas || 0, ayuda: "Citas creadas ese día en el calendario de GoHighLevel (sin las canceladas)." },
  { grupo: "Appointment setting", titulo: "% agendamiento", tipo: "pct", ratio: true, n: (x) => kDiv(x.agendadas || 0, x.ofertas || 0), ayuda: "LL agendadas ÷ ofertas hechas." },
  { grupo: "Ventas", titulo: "LL tomadas", tipo: "int", n: (x) => x.tomadas || 0, ayuda: "Llamadas de ese día a las que la persona vino (marcadas en la agenda o con venta)." },
  { grupo: "Ventas", titulo: "% asistencia", tipo: "pct", ratio: true, n: (x) => kDiv(x.tomadas || 0, x.programadas || 0), ayuda: "LL tomadas ÷ llamadas programadas ese día (no canceladas)." },
  { grupo: "Ventas", titulo: "LL calificadas", tipo: "int", n: (x) => x.calificadas || 0, ayuda: "Llamadas tomadas menos las marcadas «No cualifica» en el motivo." },
  { grupo: "Ventas", titulo: "% calificación", tipo: "pct", ratio: true, n: (x) => kDiv(x.calificadas || 0, x.tomadas || 0), ayuda: "LL calificadas ÷ LL tomadas." },
  { grupo: "Ventas", titulo: "Unidades vendidas", tipo: "int", n: (x) => x.unidades || 0, ayuda: "Ventas nuevas ese día (Hotmart, Stripe, Whop, manuales y llamadas marcadas como venta aún sin cobro). Las cuotas no cuentan como venta nueva." },
  { grupo: "Ventas", titulo: "% de cierre", tipo: "pct", ratio: true, n: (x) => kDiv(x.ventasLlamada || 0, x.calificadas || 0), ayuda: "Llamadas con venta ÷ LL calificadas (por día de la llamada)." },
  { grupo: "Ventas", titulo: "Dinero recolectado", tipo: "eur", n: (x) => x.cash || 0, ayuda: "Cash collect: lo que entra ese día tras comisiones (Hotmart, Stripe, Whop, Sequra…), incluidas las cuotas de ventas anteriores." },
  { grupo: "Ventas", titulo: "Total vendido", tipo: "eur", n: (x) => x.vendido || 0, ayuda: "Facturación: valor total de las ventas nuevas de ese día (también lo que queda por cobrar a plazos)." },
];
const verKpi = (c: ColKpi, x: K) => {
  if (!Object.keys(x).length) return "—";
  const v = c.n(x);
  if (v == null) return "—";
  const base = c.tipo === "pct" ? `${Math.round(v * 100)}%` : c.tipo === "eur" ? kEur(v) : kInt(v);
  return base + (c.extra ? c.extra(x) : "");
};
// Para pegar en Google Sheets: números sin símbolos ni separadores de miles (los % como fracción).
const crudoKpi = (c: ColKpi, x: K) => { const v = c.n(x); return v == null ? "" : c.tipo === "int" ? String(Math.round(v)) : String(Math.round(v * (c.tipo === "pct" ? 10000 : 100)) / (c.tipo === "pct" ? 10000 : 100)); };
const sumarK = (filas: (K | undefined)[]) => {
  const t: K = {};
  filas.forEach((x) => { if (!x) return; Object.entries(x).forEach(([k, v]) => { if (k === "conEventos") t[k] = Math.max(t[k] || 0, v); else t[k] = (t[k] || 0) + v; }); });
  if (!filas.some((x) => x && x.nuevos != null)) delete t.nuevos;
  if (!filas.some((x) => x && x.bajas != null)) delete t.bajas;
  return t;
};

// Objetivos orientativos de cada paso del embudo (en %). Sirven para señalar el cuello de botella.
const OBJETIVOS = { responden: 15, final: 25, datos: 70, agendan: 60, vienen: 70, compran: 25 };

const PESTANAS = [
  ["resumen", "Resumen"],
  ["kpis", "KPIs diarios"],
  ["informe", "Informe consultor"],
  ["tareas", "Tareas"],
  ["recorrido", "Recorrido"],
  ["agenda", "Agenda"],
  ["ofertas", "Ofertas clientas"],
  ["estudio", "Estudio y propuestas"],
  ["embudo", "Embudo"],
  ["captacion", "Captación"],
  ["anuncios", "Anuncios"],
  ["gastos", "Gastos y beneficio"],
  ["ventas", "Llamadas y ventas"],
  ["contenido", "Contenido"],
  ["historias", "Historias"],
  ["fuentes", "Orígenes y conexiones"],
  ["equipo", "Equipo y accesos"],
] as const;
type Pestana = (typeof PESTANAS)[number][0];

// Iconos de la barra lateral (trazo simple, 24x24).
const ICONOS: Record<string, string> = {
  informe: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7M9 9h3",
  resumen: "M3 12l9-8 9 8M5 10v10h14V10", ofertas: "M12 3c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z", equipo: "M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6M2 20v-1a6 6 0 0 1 12 0v1M17 11a3 3 0 1 0 0-6M16 14a6 6 0 0 1 6 5v1", kpis: "M4 4h16v16H4zM4 9h16M4 14h16M9 4v16M14 4v16", tareas: "M9 11l3 3 8-8M4 6h4M4 12h2M4 18h12", agenda: "M4 6h16v14H4zM4 10h16M9 3v4M15 3v4", recorrido: "M5 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM19 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM7 17h6a3 3 0 0 0 0-6h-2a3 3 0 0 1 0-6h6",
  estudio: "M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z", embudo: "M3 4h18l-7 9v6l-4 2v-8z", captacion: "M4 20v-1a5 5 0 0 1 10 0v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M17 11l2 2 4-4",
  anuncios: "M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1zM16 9a4 4 0 0 1 0 6", gastos: "M3 7h18v12H3zM3 11h18M7 15h3", ventas: "M5 4h3l2 5-2 1a11 11 0 0 0 6 6l1-2 5 2v3a2 2 0 0 1-2 2A17 17 0 0 1 3 6a2 2 0 0 1 2-2",
  contenido: "M4 5h16v14H4zM10 9l5 3-5 3z", historias: "M12 3a9 9 0 1 0 9 9M12 7a5 5 0 1 0 5 5M15 3.5a9 9 0 0 1 5.5 5.5", fuentes: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
};
function Icono({ k }: { k: string }) {
  return <svg className="pn-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICONOS[k] || ICONOS.resumen} /></svg>;
}
const fmtLargo = new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", weekday: "long", day: "numeric", month: "long" });

// ---------- Utilidades ----------
const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
const hoyMadrid = () => fmtDia.format(new Date());
const nombreFuente = (f: string) => (f === "hotmart" ? "Hotmart" : f === "whop" ? "Whop" : f === "stripe" ? "Stripe" : f);
const sumarDias = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const MESES_LARGOS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const ANIO_ACTUAL = new Date().getFullYear();
const dia = (iso: string) => { const s = String(iso).slice(0, 10); const y = Number(s.slice(0, 4)); return `${Number(s.slice(8, 10))} ${MESES[Number(s.slice(5, 7)) - 1]}${y && y !== ANIO_ACTUAL ? ` ${y}` : ""}`; };
const franjaHora = (iso: string) => { const h = Number(String(iso).slice(11, 13)); return h < 6 ? "00-05" : h < 10 ? "06-09" : h < 14 ? "10-13" : h < 19 ? "14-18" : "19-23"; };
const fechaHora = (iso: string) => `${dia(iso)} · ${String(iso).slice(11, 16)}`;
const int = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? "—" : Math.round(n).toLocaleString("es-ES"));
const pct = (n: number | null | undefined) => (n == null ? "—" : `${n}%`);
const eur = (n: number | null | undefined) => (n == null ? "—" : `${Math.round(n).toLocaleString("es-ES")} €`);
const eur2 = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : `${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`);
const coste = (gasto: number, n: number) => (n > 0 && gasto > 0 ? gasto / n : null);
const ratio = (a: number, b: number) => (b ? Math.round((100 * a) / b) : null);
const num = (v: unknown) => Number(v) || 0;
const hace = (iso?: string) => {
  if (!iso) return "nunca";
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  if (min < 60 * 36) return `hace ${Math.round(min / 60)} h`;
  return `hace ${Math.round(min / 1440)} días`;
};
type Tono = "ok" | "warn" | "bad" | "neutro";
const tonoObjetivo = (v: number | null, objetivo: number): Tono => (v == null ? "neutro" : v >= objetivo ? "ok" : v >= objetivo * 0.7 ? "warn" : "bad");

// ---------- Piezas visuales ----------
function Spark({ valores, color = "var(--pn-ink)" }: { valores: number[]; color?: string }) {
  if (valores.length < 2 || valores.every((v) => v === 0)) return <div className="pn-spark pn-spark-vacia" />;
  const max = Math.max(...valores, 1);
  const pts = valores.map((v, i) => `${(i / (valores.length - 1)) * 100},${30 - (v / max) * 26 - 2}`);
  return (
    <svg className="pn-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,30 ${pts.join(" ")} 100,30`} fill={color} opacity="0.12" />
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

function Kpi({ etiqueta, valor, pie, spark, tono = "neutro", destacado }: { etiqueta: string; valor: string; pie?: React.ReactNode; spark?: number[]; tono?: Tono; destacado?: boolean }) {
  return (
    <div className={`pn-kpi tono-${tono}${destacado ? " is-dest" : ""}`}>
      <div className="pn-kpi-top"><span className="pn-kpi-label">{etiqueta}</span>{tono !== "neutro" && <span className={`pn-dot tono-${tono}`} aria-hidden="true" />}</div>
      <span className="pn-kpi-valor">{valor}</span>
      {pie && <span className="pn-kpi-pie">{pie}</span>}
      {spark && <Spark valores={spark} />}
    </div>
  );
}

function Donut({ partes, centro, sub }: { partes: { etiqueta: string; valor: number; color: string }[]; centro: string; sub: string }) {
  const total = partes.reduce((t, p) => t + p.valor, 0);
  const R = 42, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="pn-donut">
      <svg viewBox="0 0 100 100" role="img" aria-label={partes.map((p) => `${p.etiqueta}: ${p.valor}`).join(", ")}>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--pn-track)" strokeWidth="12" />
        {total > 0 && partes.map((p) => {
          const largo = (p.valor / total) * C;
          const el = <circle key={p.etiqueta} cx="50" cy="50" r={R} fill="none" stroke={p.color} strokeWidth="12" strokeDasharray={`${largo} ${C - largo}`} strokeDashoffset={-acc} transform="rotate(-90 50 50)" />;
          acc += largo;
          return el;
        })}
        <text x="50" y="49" textAnchor="middle" className="pn-donut-c">{centro}</text>
        <text x="50" y="62" textAnchor="middle" className="pn-donut-s">{sub}</text>
      </svg>
      <ul className="pn-leyenda">
        {partes.map((p) => <li key={p.etiqueta}><i style={{ background: p.color }} />{p.etiqueta}<b>{int(p.valor)}</b></li>)}
      </ul>
    </div>
  );
}

type Serie = { clave: string; nombre: string; color: string };
function Barras({ filas, series, etiqueta, vacio, extra, alto = 190 }: { filas: ({ x: string } & Record<string, number | string>)[]; series: Serie[]; etiqueta: (x: string) => string; vacio: string; extra?: (f: Record<string, number | string>) => string; alto?: number }) {
  const [activo, setActivo] = useState<number | null>(null);
  const total = (f: Record<string, number | string>) => series.reduce((t, s) => t + num(f[s.clave]), 0);
  const max = Math.max(1, ...filas.map(total));
  if (!filas.length || filas.every((f) => total(f) === 0)) return <p className="pn-vacio">{vacio}</p>;
  const cada = Math.max(1, Math.ceil(filas.length / 10));
  const i = activo ?? filas.length - 1;
  return (
    <div className="pn-chart" onMouseLeave={() => setActivo(null)}>
      <div className="pn-tip" aria-live="polite">
        <b>{etiqueta(filas[i].x)}</b>
        {series.map((s) => <span key={s.clave}><i style={{ background: s.color }} />{s.nombre}: <b>{int(num(filas[i][s.clave]))}</b></span>)}
        {extra && <span>{extra(filas[i])}</span>}
      </div>
      <div className="pn-bars" style={{ height: alto }} role="img" aria-label={`Gráfico por días: ${series.map((s) => s.nombre).join(", ")}`}>
        {filas.map((f, k) => (
          <div key={f.x} className={`pn-col${k === i ? " is-on" : ""}`} onMouseEnter={() => setActivo(k)} onClick={() => setActivo(k)}>
            <div className="pn-stack" style={{ height: `${(100 * total(f)) / max}%` }}>
              {series.map((s) => num(f[s.clave]) > 0 && <div key={s.clave} style={{ flexGrow: num(f[s.clave]), background: s.color }} />)}
            </div>
            <span className="pn-xlab">{k % cada === 0 ? etiqueta(f.x) : ""}</span>
          </div>
        ))}
      </div>
      {series.length > 1 && <ul className="pn-leyenda pn-leyenda-h">{series.map((s) => <li key={s.clave}><i style={{ background: s.color }} />{s.nombre}</li>)}</ul>}
    </div>
  );
}

function SiNo({ valor, onCambio, desactivado, etiqueta }: { valor: string; onCambio: (v: "" | "si" | "no") => void; desactivado?: boolean; etiqueta: string }) {
  return (
    <span className="pn-seg" role="group" aria-label={etiqueta}>
      {(["si", "no"] as const).map((v) => (
        <button key={v} type="button" className={v} disabled={desactivado} aria-pressed={valor === v} onClick={() => onCambio(valor === v ? "" : v)}>
          {v === "si" ? "Sí" : "No"}
        </button>
      ))}
    </span>
  );
}

function Seccion({ titulo, sub, children, accion }: { titulo: string; sub?: string; children: React.ReactNode; accion?: React.ReactNode }) {
  return (
    <section className="pn-panel">
      <div className="pn-panel-head">
        <div><h2>{titulo}</h2>{sub && <p className="pn-sub">{sub}</p>}</div>
        {accion}
      </div>
      {children}
    </section>
  );
}

const CAT_PREGUNTA: Record<string, string> = {
  llamada: "Cuando les proponemos la llamada", datos: "Cuando les pedimos el correo o el teléfono", dinero: "Cuando sale el dinero o la inversión",
  probado: "Al preguntar qué han probado antes", tiempo: "Al preguntar cuánto tiempo llevan así", motivo: "Al preguntar por qué ahora o cuánto les importa",
  situacion: "Al preguntar por su situación (trabajo, turnos, hijos…)", objetivo: "Al preguntar por su objetivo (peso, energía, ropa…)",
  apertura: "Tras el primer mensaje", agradecimiento: "Tras un «gracias» sin pregunta", otra: "Otros mensajes",
};
const FRANJAS = ["00-05", "06-09", "10-13", "14-18", "19-23"];
function FilaBarra({ etiqueta, valor, max, derecha, tono = "neutro", sub }: { etiqueta: React.ReactNode; valor: number; max: number; derecha: React.ReactNode; tono?: Tono; sub?: React.ReactNode }) {
  return (
    <div className={`pn-fb tono-${tono}`}>
      <div className="pn-fb-top"><span>{etiqueta}</span><b>{derecha}</b></div>
      <div className="pn-fb-barra"><div style={{ width: `${max ? Math.max(2, (100 * valor) / max) : 0}%` }} /></div>
      {sub && <small>{sub}</small>}
    </div>
  );
}

// ---------- Panel ----------
export default function PanelClient({ datos: datosIniciales, almacen, conexiones, usuario }: { datos: Datos; almacen: boolean; conexiones: Conexiones; usuario: Usuario }) {
  const esAdmin = usuario.rol === "duena";
  // Secciones que ve esta persona (el equipo, solo las de sus áreas; «Equipo y accesos», solo la cuenta principal).
  const visibles = PESTANAS.filter(([k]) => (k === "equipo" || k === "informe" ? esAdmin : esAdmin || usuario.areas.includes(k)));
  // Cambios hechos en GoHighLevel desde el panel (cancelar, reprogramar, asistencia), aplicados sin recargar.
  const [cambiosCita, setCambiosCita] = useState<Record<string, { estado: string; fecha: string }>>({});
  const [citasNuevas, setCitasNuevas] = useState<Agenda[]>([]);
  const datos = useMemo(() => (Object.keys(cambiosCita).length || citasNuevas.length
    ? { ...datosIniciales, agendas: [...citasNuevas.filter((n) => !datosIniciales.agendas.some((a) => a.id === n.id)), ...datosIniciales.agendas].map((a) => (cambiosCita[a.id] ? { ...a, ...cambiosCita[a.id] } : a)) }
    : datosIniciales), [datosIniciales, cambiosCita, citasNuevas]);
  const [pestana, setPestana] = useState<Pestana>((visibles[0]?.[0] || "resumen") as Pestana);
  // Periodo: "mes", N días hacia atrás o una semana concreta ("sem:AAAA-MM-DD", su lunes).
  const [periodo, setPeriodo] = useState<number | "mes" | string>("mes");
  const [origen, setOrigen] = useState<"todas" | Origen>("todas");
  const [resultados, setResultados] = useState<Record<string, Resultado>>(datos.resultados || {});
  const [error, setError] = useState("");
  const [actualizando, setActualizando] = useState<"" | "rapida" | "completa">("");
  const [msgAct, setMsgAct] = useState("");

  useEffect(() => {
    const leer = () => { const h = window.location.hash.slice(1); if (visibles.some(([k]) => k === h)) setPestana(h as Pestana); };
    leer();
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, []);
  // Secciones que no dependen del periodo elegido arriba.
  const sinPeriodo = pestana === "ofertas" || pestana === "equipo" || pestana === "informe";
  const irA = (p: Pestana) => { setPestana(p); history.replaceState(null, "", `#${p}`); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const hoy = hoyMadrid();
  const esSemana = typeof periodo === "string" && periodo.startsWith("sem:");
  const desde = esSemana ? String(periodo).slice(4) : periodo === "mes" ? `${hoy.slice(0, 8)}01` : sumarDias(hoy, -Number(periodo));
  const finSemana = esSemana ? sumarDias(desde, 6) : "";
  // tope: límite superior de los filtros (sin límite en los periodos hasta hoy, para incluir llamadas futuras); hasta: último día de las series.
  const tope = esSemana ? finSemana : "9999-12-31";
  const hasta = esSemana && finSemana < hoy ? finSemana : hoy;
  const dias = esSemana ? Math.max(1, Math.round((Date.parse(`${hasta}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 864e5) + 1) : Math.max(1, Math.round((Date.parse(`${hoy}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / 864e5));
  const nombrePeriodo = esSemana ? `en la semana del ${dia(desde)} al ${dia(finSemana)}${finSemana > hoy ? " (en curso)" : ""}` : periodo === "mes" ? `en ${MESES_LARGOS[Number(hoy.slice(5, 7)) - 1]}` : `en los últimos ${periodo} días`;
  const lunesHoy = (() => { const d = new Date(`${hoy}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); })();
  const semanasElegibles = Array.from({ length: 60 }, (_, i) => sumarDias(lunesHoy, -7 * i));

  // ----- Llamadas -----
  const [manuales, setManuales] = useState<Venta[]>(datos.ventasManuales || []);
  const [excluidas, setExcluidas] = useState<Record<string, { fecha: string; motivo?: string }>>(datos.ventasExcluidas || {});
  const cobradas = useMemo(() => [...(datos.ventas || []), ...manuales].filter((v) => COBRADAS.has(String(v.estado).toUpperCase()) && !excluidas[v.id]), [datos.ventas, manuales, excluidas]);
  const [comisiones, setComisiones] = useState<Record<string, number>>(datos.comisiones || {});
  const pctComision = (v: Venta) => {
    const k = v.fuente === "manual" ? String(v.metodo || "Transferencia") : v.fuente;
    if (typeof comisiones[k] === "number") return comisiones[k];
    return v.fuente === "manual" ? (METODOS_COBRO.find((m) => m[0] === k)?.[1] ?? 0) : 0;
  };
  // Lo que llega de verdad: el neto exacto si la plataforma lo da o lo apuntaste; si no, se descuenta el % del método.
  const netoDe = (v: Venta) => (typeof v.neto === "number" ? v.neto : Math.round(v.importe * (1 - pctComision(v) / 100) * 100) / 100);
  const ventasExcluidasLista = useMemo(() => (datos.ventas || []).filter((v) => excluidas[v.id]).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)), [datos.ventas, excluidas]);
  async function excluirVenta(v: Venta, excluir: boolean) {
    const prev = excluidas;
    setExcluidas((e) => { const n = { ...e }; if (excluir) n[v.id] = { fecha: new Date().toISOString() }; else delete n[v.id]; return n; });
    try {
      const r = await fetch("/api/panel/ventas-excluidas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: v.id, excluir }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Error");
    } catch (err) {
      setExcluidas(prev);
      setErrVenta(`No se ha podido ${excluir ? "quitar" : "recuperar"} la venta: ${err instanceof Error ? err.message : "error"}`);
    }
  }
  const hayVentasAuto = Boolean(conexiones.hotmart || conexiones.stripe || conexiones.whop || manuales.length);
  // Venta de Hotmart/Stripe del mismo correo, desde 2 días antes hasta 30 días después de la llamada.
  const ventaDeLlamada = useMemo(() => (a: Agenda) => {
    const porLlamada = cobradas.find((v) => v.agendaId === a.id);
    if (porLlamada) return porLlamada;
    const em = String(a.email || "").toLowerCase();
    if (!em) return null;
    const t = new Date(a.fecha).getTime();
    return cobradas.find((v) => v.email === em && new Date(v.fecha).getTime() >= t - 2 * 864e5 && new Date(v.fecha).getTime() <= t + 30 * 864e5) || null;
  }, [cobradas]);

  const evaluar = useMemo(() => {
    const ahora = Date.now();
    return (a: Agenda) => {
        const r = resultados[a.id];
        const auto = ventaDeLlamada(a);
        if (auto && auto.agendaId === a.id) {
          // Venta unida a esta llamada a propósito: manda sobre lo marcado.
          const imp = r && r.vendido === "si" && typeof r.importe === "number" ? r.importe : auto.importe;
          return { ...a, pasada: new Date(a.fecha).getTime() < ahora, asistio: "si", vendido: "si", importe: imp, auto: true };
        }
        const asistio = r && (r.asistio === "si" || r.asistio === "no") ? r.asistio : auto ? "si" : a.estado === "SHOWED" ? "si" : a.estado === "NO_SHOW" ? "no" : "";
        const vendido = asistio === "si" && r && (r.vendido === "si" || r.vendido === "no") ? r.vendido : asistio === "si" && auto ? "si" : "";
        const importe = vendido === "si" && r && typeof r.importe === "number" ? r.importe : vendido === "si" && auto ? auto.importe : null;
        return { ...a, pasada: new Date(a.fecha).getTime() < ahora, asistio, vendido, importe, auto: Boolean(auto && !(r && r.vendido)) };
    };
  }, [resultados, ventaDeLlamada]);
  const llamadas = useMemo(() => datos.agendas.filter((a) => a.estado !== "CANCELLED" && String(a.fecha).slice(0, 10) >= desde && String(a.fecha).slice(0, 10) <= tope).map(evaluar), [datos.agendas, desde, tope, evaluar]);

  const [valores, setValores] = useState<Record<string, number>>(datos.valoresVenta || {});
  const claveCli = (v: Venta) => String(v.email || v.id).toLowerCase();
  const ventasPeriodo = useMemo(() => {
    const lista = cobradas.filter((v) => String(v.fecha).slice(0, 10) >= desde && String(v.fecha).slice(0, 10) <= tope).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    const emailsLlamada = new Set(datos.agendas.map((a) => String(a.email || "").toLowerCase()).filter(Boolean));
    const bruto = lista.reduce((s, v) => s + v.importe, 0); // lo que pagaron las clientas en el periodo
    const total = lista.reduce((s, v) => s + netoDe(v), 0); // cash collect: lo que te llega tras comisiones
    const compradoras = new Set(lista.map((v) => v.email || v.id));
    const idsAgenda = new Set(datos.agendas.map((a) => a.id));
    const conLlamada = (v: Venta) => emailsLlamada.has(v.email) || Boolean(v.agendaId && idsAgenda.has(v.agendaId));
    const deLlamada = lista.filter(conLlamada);
    const compradorasLlamada = new Set(deLlamada.map((v) => v.email || v.agendaId || v.id));

    // Ventas (no clientas): cada compra de Hotmart es una venta; un cobro de Stripe o manual que llega poco después
    // de otro parecido de la misma clienta es una cuota de esa venta; el resto son ventas nuevas.
    type VentaAgr = { clave: string; claveCli: string; nombre: string; email: string; producto: string; primero: string; cobros: Venta[]; cobrado: number; base: number };
    const ventasAgr: VentaAgr[] = [];
    const actual = new Map<string, VentaAgr>();
    [...cobradas].sort((a, b) => (a.fecha < b.fecha ? -1 : 1)).forEach((v) => {
      const kc = claveCli(v);
      const va = actual.get(kc);
      const ult = va?.cobros[va.cobros.length - 1];
      const gap = ult ? (new Date(v.fecha).getTime() - new Date(ult.fecha).getTime()) / 864e5 : Infinity;
      const desc = String(v.producto || "").toLowerCase();
      const parecido = va ? Math.abs(v.importe - va.base) <= Math.max(5, va.base * 0.15) : false;
      const esCuota = Boolean(va) && v.fuente !== "hotmart" && (desc.includes("subscription update") ? gap <= 120 : gap <= 75 && parecido);
      if (esCuota && va) { va.cobros.push(v); va.cobrado += v.importe; if (!va.nombre && v.nombre) va.nombre = v.nombre; return; }
      const nueva: VentaAgr = { clave: String(v.id).toLowerCase(), claveCli: kc, nombre: v.nombre, email: v.email, producto: v.producto, primero: v.fecha, cobros: [v], cobrado: v.importe, base: v.importe };
      ventasAgr.push(nueva); actual.set(kc, nueva);
    });
    // Precios completos conocidos (compras de Hotmart) para estimar el total de las ventas a plazos.
    const precios = Array.from(new Set(cobradas.filter((v) => v.fuente === "hotmart" && v.importe >= 300).map((v) => Math.round(v.importe)))).sort((a, b) => a - b);
    const estimar = (cuota: number) => {
      for (const p of precios) for (let n = 2; n <= 12; n++) if (Math.abs(p - n * cuota) <= p * 0.015) return { valor: p, n };
      return null;
    };
    // Importe que marcaste a mano en su llamada (valor de la venta), por correo.
    const marcadoPorEmail = new Map<string, number>();
    datos.agendas.forEach((a) => { const r = resultados[a.id]; const em = String(a.email || "").toLowerCase(); if (em && r && r.vendido === "si" && typeof r.importe === "number" && r.importe > 0) marcadoPorEmail.set(em, r.importe); });
    const valorDe = (c: VentaAgr): { valor: number; fuente: string } => {
      if (typeof valores[c.clave] === "number") return { valor: valores[c.clave], fuente: "tú" };
      const m = c.email ? marcadoPorEmail.get(c.email.toLowerCase()) : undefined;
      if (m && m >= c.cobrado) return { valor: m, fuente: "llamada" };
      if (c.cobros[0].fuente !== "hotmart") { const e = estimar(c.base); if (e && e.valor >= c.cobrado) return { valor: e.valor, fuente: `estimado: ${e.n} cuotas de ${Math.round(c.base)} €` }; }
      return { valor: c.cobrado, fuente: "cobrado" };
    };
    const nuevas = ventasAgr.filter((c) => String(c.primero).slice(0, 10) >= desde && String(c.primero).slice(0, 10) <= tope)
      .map((c) => { const v = valorDe(c); return { ...c, valor: v.valor, fuente: v.fuente, pendiente: Math.max(0, v.valor - c.cobrado), netoCobrado: c.cobros.reduce((t, x) => t + netoDe(x), 0) }; })
      .sort((a, b) => (a.primero < b.primero ? 1 : -1));
    // Ventas cerradas en llamadas del periodo, con importe, sin ningún cobro registrado (pendientes de cobrar del todo).
    const emailsCobro = new Set(cobradas.map((v) => String(v.email || "").toLowerCase()).filter(Boolean));
    const sinCobro = datos.agendas.filter((a) => {
      const r = resultados[a.id]; const em = String(a.email || "").toLowerCase();
      return String(a.fecha).slice(0, 10) >= desde && String(a.fecha).slice(0, 10) <= tope && a.estado !== "CANCELLED" && r && r.vendido === "si" && typeof r.importe === "number" && r.importe > 0 && !(em && emailsCobro.has(em)) && !cobradas.some((v) => v.agendaId === a.id);
    }).map((a) => ({ id: a.id, nombre: a.nombre, fecha: a.fecha, valor: resultados[a.id].importe as number }));
    const facturacion = nuevas.reduce((t, c) => t + c.valor, 0) + sinCobro.reduce((t, x) => t + x.valor, 0);
    const pendiente = nuevas.reduce((t, c) => t + c.pendiente, 0) + sinCobro.reduce((t, x) => t + x.valor, 0);
    const idsNuevas = new Set(nuevas.flatMap((c) => c.cobros.map((v) => v.id)));
    const cashNuevas = lista.filter((v) => idsNuevas.has(v.id)).reduce((t, v) => t + netoDe(v), 0);
    const brutoNuevas = lista.filter((v) => idsNuevas.has(v.id)).reduce((t, v) => t + v.importe, 0);
    const nVentas = nuevas.length + sinCobro.length;
    // Todas las ventas (sin filtro de periodo) para la hoja de KPIs diarios.
    const todas = ventasAgr.map((c) => ({ primero: c.primero, valor: valorDe(c).valor, email: c.email }));
    const sinCobroTodas = datos.agendas.filter((a) => {
      const r = resultados[a.id]; const em = String(a.email || "").toLowerCase();
      return a.estado !== "CANCELLED" && r && r.vendido === "si" && typeof r.importe === "number" && r.importe > 0 && !(em && emailsCobro.has(em)) && !cobradas.some((v) => v.agendaId === a.id);
    }).map((a) => ({ primero: a.fecha, valor: resultados[a.id].importe as number, email: String(a.email || "") }));
    const agr = ventasAgr.map((c) => ({ claveCli: c.claveCli, primero: c.primero, valor: valorDe(c).valor, cobros: c.cobros.map((x) => x.id) }));
    return { todas, sinCobroTodas, agr,
      conLlamada, lista, total: Math.round(total), n: compradoras.size, cobros: lista.length, deLlamada: compradorasLlamada.size, totalLlamada: Math.round(deLlamada.reduce((s, v) => s + v.importe, 0)), emailsLlamada,
      nuevas, sinCobro, facturacion: Math.round(facturacion), pendiente: Math.round(pendiente), nVentas,
      ticket: nVentas ? Math.round(facturacion / nVentas) : null, cashNuevas: Math.round(cashNuevas), cashAnteriores: Math.round(total - cashNuevas),
      bruto: Math.round(bruto), comisionesPeriodo: Math.round(bruto - total), brutoNuevas: Math.round(brutoNuevas),
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cobradas, desde, tope, datos.agendas, resultados, valores, comisiones]);

  // ---------- KPIs diarios (misma estructura que la hoja «KPIs Funnel Instagram») ----------
  const [mesKpi, setMesKpi] = useState(hoy.slice(0, 7));
  const [ordenHist, setOrdenHist] = useState<"tasa" | "respuestas" | "vistas" | "fecha">("tasa");
  const [avisoKpi, setAvisoKpi] = useState("");
  const kpiDias = useMemo(() => {
    const diaDe = (iso: string) => { const t = new Date(iso); return Number.isNaN(t.getTime()) ? String(iso).slice(0, 10) : fmtDia.format(t); };
    const esDM = (f: FilaAnuncio) => f.objetivo === "MESSAGES" || f.conversaciones > 0 || /\bdm\b|mensaje|direct/i.test(f.campana);
    const m = new Map<string, Record<string, number>>();
    const fila = (d: string) => { let x = m.get(d); if (!x) { x = {}; m.set(d, x); } return x; };
    const suma = (d: string, k: string, v = 1) => { const x = fila(d); x[k] = (x[k] || 0) + v; };
    (datos.anuncios?.filas || []).forEach((f) => { suma(f.fecha, esDM(f) ? "adsDM" : "adsTrafico", f.gasto); if (esDM(f)) suma(f.fecha, "dmMeta", f.conversaciones); });
    const ig = datos.instagram || {};
    Object.entries(ig.seguidores_dia || {}).forEach(([d, v]) => { fila(d).nuevos = Number(v) || 0; });
    Object.entries(ig.altas_dia || {}).forEach(([d, v]) => { fila(d).nuevos = Number(v) || 0; });
    Object.entries(ig.bajas_dia || {}).forEach(([d, v]) => { fila(d).bajas = Number(v) || 0; });
    Object.entries(datos.embudo).forEach(([d, e]) => {
      const x = fila(d);
      x.inbound = Math.max(0, num(e.mensaje_entran));
      x.auto = Math.max(0, num(e.palabra_entran)) + Math.max(0, num(e.leadmagnet_entran));
      x.aperturas = num(e.ap_b) + num(e.ap_s) + num(e.ap_h) + num(e.ap_o);
      if (e.k_conv != null) { x.conv = num(e.k_conv); x.ofertas = num(e.k_ofertas); x.datosDados = num(e.k_datos); x.conEventos = 1; }
    });
    const ahora = Date.now();
    datos.agendas.filter((a) => a.estado !== "CANCELLED").forEach((a) => {
      if (a.reservada) suma(diaDe(a.reservada), "agendadas");
      if (new Date(a.fecha).getTime() >= ahora) return;
      const d = diaDe(a.fecha); const l = evaluar(a);
      suma(d, "programadas");
      if (l.asistio === "si") {
        suma(d, "tomadas");
        const noCualifica = l.vendido === "no" && String(resultados[a.id]?.motivo || "").startsWith("No cualifica");
        if (!noCualifica) suma(d, "calificadas");
        if (l.vendido === "si") suma(d, "ventasLlamada");
      }
      if (!l.asistio) suma(d, "sinMarcar");
    });
    [...ventasPeriodo.todas, ...ventasPeriodo.sinCobroTodas].forEach((v) => { const d = diaDe(v.primero); suma(d, "unidades"); suma(d, "vendido", v.valor); });
    cobradas.forEach((v) => { const d = diaDe(v.fecha); suma(d, "cash", netoDe(v)); suma(d, "cashBruto", v.importe); });
    return m;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datos.anuncios, datos.instagram, datos.embudo, datos.agendas, evaluar, resultados, ventasPeriodo, cobradas, comisiones]);

  const gastoVacio = () => ({ id: "", concepto: "", categoria: CATEGORIAS_GASTO[0][0], importe: "", tipo: "mensual" as "mensual" | "puntual", fecha: hoyMadrid(), desde: `${hoyMadrid().slice(0, 8)}01`, hasta: "", captacion: true });
  const [formGasto, setFormGasto] = useState<ReturnType<typeof gastoVacio> | null>(null);
  const [guardandoGasto, setGuardandoGasto] = useState(false);
  const [errGasto, setErrGasto] = useState("");
  async function enviarGasto(cuerpo: Record<string, unknown>) {
    const r = await fetch("/api/panel/gastos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || `error ${r.status}`);
    setGastos((l) => { const i = l.findIndex((x) => x.id === j.gasto.id); if (i >= 0) { const n = [...l]; n[i] = j.gasto; return n; } return [...l, j.gasto]; });
  }
  async function guardarGasto(ev: React.FormEvent) {
    ev.preventDefault(); if (!formGasto) return;
    setGuardandoGasto(true); setErrGasto("");
    try { await enviarGasto({ ...formGasto, id: formGasto.id || undefined, hasta: formGasto.hasta || undefined }); setFormGasto(null); }
    catch (err) { setErrGasto(err instanceof Error ? err.message : "No se pudo guardar"); }
    setGuardandoGasto(false);
  }
  async function guardarGastoDirecto(g: Gasto) { try { await enviarGasto(g as unknown as Record<string, unknown>); } catch (err) { setError(`No se ha guardado: ${err instanceof Error ? err.message : "error"}`); } }
  async function borrarGasto(id: string) {
    const r = await fetch(`/api/panel/gastos?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) setGastos((l) => l.filter((x) => x.id !== id));
  }

  async function guardarValor(clave: string, valor: number | null) {
    const prev = valores[clave];
    setValores((v) => { const n = { ...v }; if (valor == null) delete n[clave]; else n[clave] = valor; return n; });
    try {
      const r = await fetch("/api/panel/valores-venta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ clave, valor }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Error");
    } catch (err) {
      setValores((v) => { const n = { ...v }; if (prev == null) delete n[clave]; else n[clave] = prev; return n; });
      setError(`No se ha guardado el valor: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  const ventas = useMemo(() => {
    const reservadas = datos.agendas.filter((a) => String(a.reservada).slice(0, 10) >= desde && String(a.reservada).slice(0, 10) <= tope);
    const pasadas = llamadas.filter((l) => l.pasada);
    const vinieron = pasadas.filter((l) => l.asistio === "si");
    const noVinieron = pasadas.filter((l) => l.asistio === "no").length;
    const cerradas = vinieron.filter((l) => l.vendido === "si");
    const noCerradas = vinieron.filter((l) => l.vendido === "no").length;
    const facturacion = cerradas.reduce((s, v) => s + (v.importe || 0), 0);
    const conImporte = cerradas.filter((v) => (v.importe || 0) > 0).length;
    return {
      reservadas: reservadas.filter((a) => a.estado !== "CANCELLED").length,
      canceladas: reservadas.filter((a) => a.estado === "CANCELLED").length,
      pasadas: pasadas.length, vinieron: vinieron.length, noVinieron, sinMarcar: pasadas.length - vinieron.length - noVinieron,
      show: ratio(vinieron.length, vinieron.length + noVinieron), noshow: ratio(noVinieron, vinieron.length + noVinieron),
      cerradas: cerradas.length, noCerradas, ventaSinMarcar: vinieron.length - cerradas.length - noCerradas,
      cierre: ratio(cerradas.length, cerradas.length + noCerradas), cierreSobreLlamadas: ratio(cerradas.length, vinieron.length),
      facturacion: Math.round(facturacion), ticket: conImporte ? Math.round(facturacion / conImporte) : null,
      proximas: llamadas.filter((l) => !l.pasada).length,
    };
  }, [datos.agendas, llamadas, desde, tope]);

  // ----- Embudo por día de entrada -----
  const diasEmbudo = useMemo(() => Object.values(datos.embudo).filter((d) => d.fecha >= desde && d.fecha <= tope).sort((a, b) => (a.fecha < b.fecha ? -1 : 1)), [datos.embudo, desde, tope]);

  const calcularEmbudo = useMemo(() => (ors: Origen[]) => {
    const suma = (k: string) => diasEmbudo.reduce((t, d) => t + ors.reduce((u, o) => u + num(d[`${o}_${k}`]), 0), 0);
    const ids = new Set<string>();
    diasEmbudo.forEach((d) => ors.forEach((o) => (d.ids?.[o] || []).forEach((x) => ids.add(x))));
    const agendaron = new Set(datos.agendas.filter((a) => a.estado !== "CANCELLED" && ids.has(a.contacto)).map((a) => a.contacto)).size;
    const vinieron = new Set(llamadas.filter((l) => l.asistio === "si" && ids.has(l.contacto)).map((l) => l.contacto)).size;
    const pag = llamadas.filter((l) => l.vendido === "si" && ids.has(l.contacto));
    return {
      entran: suma("entran"), conversan: suma("conversan"), final: suma("final"), datos: suma("datos"),
      agendan: agendaron, vienen: vinieron, pagan: new Set(pag.map((l) => l.contacto)).size,
      facturacion: Math.round(pag.reduce((s, l) => s + (l.importe || 0), 0)),
    };
  }, [diasEmbudo, datos.agendas, llamadas]);

  const e = useMemo(() => calcularEmbudo(origen === "todas" ? ORIGENES.map((o) => o[0]) : [origen]), [calcularEmbudo, origen]);

  const pasos = useMemo(() => {
    const lista = [
      { id: "responden", nombre: "Responden al primer mensaje", de: e.entran, a: e.conversan, obj: OBJETIVOS.responden },
      { id: "final", nombre: "Llegan al final de la conversación", de: e.conversan, a: e.final, obj: OBJETIVOS.final },
      { id: "datos", nombre: "Nos dan sus datos", de: e.final, a: e.datos, obj: OBJETIVOS.datos },
      { id: "agendan", nombre: "Agendan la llamada", de: e.datos, a: e.agendan, obj: OBJETIVOS.agendan },
      { id: "vienen", nombre: "Vienen a la llamada", de: e.agendan, a: e.vienen, obj: OBJETIVOS.vienen },
      { id: "compran", nombre: "Compran", de: e.vienen, a: e.pagan, obj: OBJETIVOS.compran },
    ];
    return lista.map((p) => { const tasa = ratio(p.a, p.de); return { ...p, tasa, tono: tonoObjetivo(tasa, p.obj), perdidas: Math.max(0, p.de - p.a), indice: tasa == null ? Infinity : tasa / p.obj }; });
  }, [e]);
  const cuello = useMemo(() => pasos.filter((p) => p.de >= 5 && p.tasa != null).sort((a, b) => a.indice - b.indice)[0] || null, [pasos]);

  const porOrigen = useMemo(() => ORIGENES.map(([o, n]) => ({ o, n, ...calcularEmbudo([o]) })), [calcularEmbudo]);

  // ----- Detalle de pérdidas por paso (embudo interactivo) -----
  const [pasoSel, setPasoSel] = useState<string>("");
  const pdAgg = useMemo(() => {
    const ors = origen === "todas" ? ORIGENES.map((o) => o[0]) : [origen];
    const vacioDet = (): DetPerdida => ({ estado: {}, turnos: {}, cat: {}, ej: {} });
    const t = { franja: {} as Record<string, number>, perdFranja: {} as Record<string, number>, seg: 0, sinSeg: 0, p2: vacioDet(), p3: vacioDet(), sinContestar: [] as { u: string; c: string; ult: string; h: number; dia: string }[], datos: [] as { u: string; c: string; dia: string }[], dias: 0 };
    const suma = (a: Record<string, number>, b?: Record<string, number>) => Object.entries(b || {}).forEach(([k, v]) => { a[k] = (a[k] || 0) + (Number(v) || 0); });
    const sumaDet = (a: DetPerdida, b?: DetPerdida) => { if (!b) return; suma(a.estado, b.estado); suma(a.turnos, b.turnos); suma(a.cat, b.cat); Object.entries(b.ej || {}).forEach(([k, v]) => { const l = (a.ej[k] ||= []); v.forEach((x) => { if (l.length < 4 && !l.includes(x)) l.push(x); }); }); };
    diasEmbudo.forEach((d) => {
      if (!d.pd) return;
      t.dias++;
      ors.forEach((o) => {
        const p = d.pd?.[o]; if (!p) return;
        suma(t.franja, p.p1_franja); suma(t.perdFranja, p.p1_perdidas_franja); t.seg += p.p1_seguimiento || 0; t.sinSeg += p.p1_sin_seguimiento || 0;
        sumaDet(t.p2, p.p2); sumaDet(t.p3, p.p3);
        (p.sin_contestar || []).forEach((x) => t.sinContestar.push({ ...x, dia: d.fecha }));
        (p.datos || []).forEach((x) => t.datos.push({ ...x, dia: d.fecha }));
      });
    });
    return t;
  }, [diasEmbudo, origen]);

  // ----- Aperturas (bienvenidas y mensajes a seguidoras) -----
  const aperturas = useMemo(() => {
    const filas = diasEmbudo.map((d) => {
      const nuevo = d.ap_b !== undefined;
      return {
        fecha: d.fecha,
        b_env: num(nuevo ? d.ap_b : d.bienvenida_entran), b_resp: num(nuevo ? d.ap_b_resp : d.bienvenida_conversan),
        s_env: num(nuevo ? d.ap_s : d.saludo_entran), s_resp: num(nuevo ? d.ap_s_resp : d.saludo_conversan),
        o_env: num(d.ap_o) + num(d.ap_h), o_resp: num(d.ap_o_resp) + num(d.ap_h_resp),
        manual: d.ap_manual === undefined ? null : num(d.ap_manual),
        nuevo: num(d.ap_nuevo),
        entran: ORIGENES.reduce((t, [o]) => t + num(d[`${o}_entran`]), 0),
        conversan: ORIGENES.reduce((t, [o]) => t + num(d[`${o}_conversan`]), 0),
      };
    });
    const tot = filas.reduce((t, f) => ({ b_env: t.b_env + f.b_env, b_resp: t.b_resp + f.b_resp, s_env: t.s_env + f.s_env, s_resp: t.s_resp + f.s_resp, o_env: t.o_env + f.o_env, o_resp: t.o_resp + f.o_resp, manual: t.manual + (f.manual || 0) }), { b_env: 0, b_resp: 0, s_env: 0, s_resp: 0, o_env: 0, o_resp: 0, manual: 0 });
    return { filas, tot, n: filas.length };
  }, [diasEmbudo]);
  // ----- Comparación de plantillas de apertura (por día de envío, dentro del periodo) -----
  const comparaPlantillas = useMemo(() => {
    const g = datos.plantillas;
    if (!g) return [];
    const tot = new Map<string, { e: number; r: number; o: number; x: number; a: number; v: number; primero: string; ultimo: string }>();
    g.filas.forEach((f) => {
      if (f.d < desde || f.d > tope) return;
      const t = tot.get(f.p) || { e: 0, r: 0, o: 0, x: 0, a: 0, v: 0, primero: f.d, ultimo: f.d };
      t.e += f.e; t.r += f.r; t.o += f.o; t.x += f.x; t.a += f.a; t.v += f.v;
      if (f.d < t.primero) t.primero = f.d; if (f.d > t.ultimo) t.ultimo = f.d;
      tot.set(f.p, t);
    });
    return g.plantillas.filter((p) => tot.has(p.id)).map((p) => ({ ...p, ...tot.get(p.id)! }))
      .sort((a, b) => (a.id === "sueltos" ? 1 : b.id === "sueltos" ? -1 : b.e - a.e));
  }, [datos.plantillas, desde, tope]);
  const aperturasEnviadas = aperturas.tot.b_env + aperturas.tot.s_env + aperturas.tot.o_env;
  const aperturasResp = aperturas.tot.b_resp + aperturas.tot.s_resp + aperturas.tot.o_resp;
  const tasaContestacion = ratio(aperturasResp, aperturasEnviadas);

  // ----- Series diarias para mini-gráficos -----
  const serieDias = useMemo(() => { const out: string[] = []; for (let d = desde; d <= hasta; d = sumarDias(d, 1)) out.push(d); return out; }, [desde, hasta]);
  const porDia = (fn: (d: string) => number) => serieDias.map(fn);
  const embPorFecha = useMemo(() => new Map(aperturas.filas.map((f) => [f.fecha, f])), [aperturas.filas]);
  const sparkEntran = porDia((d) => embPorFecha.get(d)?.entran || 0);
  const sparkResp = porDia((d) => { const f = embPorFecha.get(d); return f ? ratio(f.b_resp + f.s_resp + f.o_resp, f.b_env + f.s_env + f.o_env) || 0 : 0; });
  const sparkAgendas = porDia((d) => datos.agendas.filter((a) => a.estado !== "CANCELLED" && String(a.reservada).slice(0, 10) === d).length);
  const sparkVentas = hayVentasAuto
    ? porDia((d) => cobradas.filter((v) => String(v.fecha).slice(0, 10) === d).reduce((s, v) => s + v.importe, 0))
    : porDia((d) => llamadas.filter((l) => l.vendido === "si" && String(l.fecha).slice(0, 10) === d).reduce((s, l) => s + (l.importe || 0), 0));
  const facturacionMostrada = hayVentasAuto ? ventasPeriodo.facturacion : ventas.facturacion;
  const cashMostrado = hayVentasAuto ? ventasPeriodo.total : null;
  const ticketMostrado = hayVentasAuto ? ventasPeriodo.ticket : ventas.ticket;

  // ----- Contenido -----
  const contenido = useMemo(() => {
    const conAgenda = new Set(datos.agendas.filter((a) => a.estado !== "CANCELLED").map((a) => a.contacto));
    const por = new Map<string, { entran: number; conversan: number; final: number; ids: string[] }>();
    Object.values(datos.contenido).forEach((r) => {
      const t = por.get(r.post) || { entran: 0, conversan: 0, final: 0, ids: [] };
      t.entran += num(r.entran); t.conversan += num(r.conversan); t.final += num(r.final); t.ids.push(...(r.ids || []));
      por.set(r.post, t);
    });
    return datos.publicaciones
      .map((p) => { const t = por.get(p.codigo) || { entran: 0, conversan: 0, final: 0, ids: [] }; const ig = (p.id && datos.instagram?.medios?.[p.id]) || {}; return { ...p, ...t, ig, agendan: new Set(t.ids.filter((x) => conAgenda.has(x))).size }; })
      .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  }, [datos.publicaciones, datos.contenido, datos.agendas, datos.instagram]);
  const hayIg = contenido.some((c) => Object.keys(c.ig).length > 0);
  const medidaPost = (c: (typeof contenido)[number]) => (hayIg ? num(c.ig.views) || num(c.ig.reach) : c.likes);
  const maxLikes = Math.max(1, ...contenido.map(medidaPost));
  const [ordenPosts, setOrdenPosts] = useState<"fecha" | "views" | "follows" | "entran">("fecha");
  const postsOrdenados = useMemo(() => {
    const l = contenido.slice();
    if (ordenPosts === "views") l.sort((a, b) => num(b.ig.views) - num(a.ig.views));
    if (ordenPosts === "follows") l.sort((a, b) => num(b.ig.follows) - num(a.ig.follows));
    if (ordenPosts === "entran") l.sort((a, b) => b.entran - a.entran);
    return l;
  }, [contenido, ordenPosts]);

  const semanas = useMemo(() => {
    const lunes = (iso: string) => { const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
    const m = new Map<string, { x: string; cerradas: number; nocerradas: number; novino: number; pendiente: number }>();
    for (let s = lunes(desde); s <= hasta; s = sumarDias(s, 7)) m.set(s, { x: s, cerradas: 0, nocerradas: 0, novino: 0, pendiente: 0 });
    llamadas.filter((l) => l.pasada).forEach((l) => {
      const k = m.get(lunes(l.fecha)); if (!k) return;
      if (l.vendido === "si") k.cerradas++; else if (l.vendido === "no") k.nocerradas++; else if (l.asistio === "no") k.novino++; else k.pendiente++;
    });
    return Array.from(m.values());
  }, [llamadas, desde, hasta]);

  const seguidoresNeto = useMemo(() => {
    const f = Object.values(datos.seguidores).filter((x) => x.fecha >= desde && x.fecha <= tope).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    return f.length > 1 ? f[f.length - 1].seguidores - f[0].seguidores : null;
  }, [datos.seguidores, desde, tope]);

  // ----- Anuncios (Meta) -----
  const igDia = useMemo(() => datos.instagram?.seguidores_dia || {}, [datos.instagram]);
  const anuncios = useMemo(() => {
    const filas = (datos.anuncios?.filas || []).filter((f) => f.fecha >= desde && f.fecha <= hasta);
    const porDiaM = new Map<string, { gasto: number; clics: number; impresiones: number }>();
    const porAnuncio = new Map<string, { anuncio: string; campana: string; gasto: number; impresiones: number; alcance: number; clics: number; dias: Set<string>; ultimo: string }>();
    const porCampana = new Map<string, { campana: string; gasto: number; impresiones: number; clics: number; anuncios: Set<string>; dias: Set<string> }>();
    for (const f of filas) {
      const d = porDiaM.get(f.fecha) || { gasto: 0, clics: 0, impresiones: 0 };
      d.gasto += f.gasto; d.clics += f.clics; d.impresiones += f.impresiones; porDiaM.set(f.fecha, d);
      const a = porAnuncio.get(f.anuncio_id) || { anuncio: f.anuncio, campana: f.campana, gasto: 0, impresiones: 0, alcance: 0, clics: 0, dias: new Set<string>(), ultimo: "" };
      a.gasto += f.gasto; a.impresiones += f.impresiones; a.alcance += f.alcance; a.clics += f.clics; if (f.gasto > 0) a.dias.add(f.fecha); if (f.fecha > a.ultimo && f.gasto > 0) a.ultimo = f.fecha; porAnuncio.set(f.anuncio_id, a);
      const c = porCampana.get(f.campana) || { campana: f.campana, gasto: 0, impresiones: 0, clics: 0, anuncios: new Set<string>(), dias: new Set<string>() };
      c.gasto += f.gasto; c.impresiones += f.impresiones; c.clics += f.clics; c.anuncios.add(f.anuncio_id); if (f.gasto > 0) c.dias.add(f.fecha); porCampana.set(f.campana, c);
    }
    const gasto = filas.reduce((t, f) => t + f.gasto, 0);
    const impresiones = filas.reduce((t, f) => t + f.impresiones, 0);
    const clics = filas.reduce((t, f) => t + f.clics, 0);
    const diasIg = Object.keys(igDia).filter((d) => d >= desde && d <= hasta);
    const seguidoresIg = diasIg.reduce((t, d) => t + num(igDia[d]), 0);
    return {
      gasto, impresiones, clics, seguidoresIg, diasIg: diasIg.length, porDia: porDiaM,
      anuncios: Array.from(porAnuncio.values()).filter((a) => a.gasto > 0).sort((a, b) => b.gasto - a.gasto),
      campanas: Array.from(porCampana.values()).filter((c) => c.gasto > 0).sort((a, b) => b.gasto - a.gasto),
    };
  }, [datos.anuncios, igDia, desde, hasta]);
  const hayAnuncios = Boolean(datos.anuncios?.filas?.length);

  // ----- Gastos (editables) prorrateados al periodo -----
  const [gastos, setGastos] = useState<Gasto[]>(datos.gastos || []);
  const gastosPeriodo = useMemo(() => {
    const diasEntre = (a: string, b: string) => Math.max(0, Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5) + 1);
    const lineas = gastos.map((g) => {
      let imp = 0;
      if (g.tipo === "puntual") imp = g.fecha && g.fecha >= desde && g.fecha <= hasta ? g.importe : 0;
      else if (g.desde) {
        const ini = g.desde > desde ? g.desde : desde, fin = g.hasta && g.hasta < hasta ? g.hasta : hasta;
        imp = ini <= fin ? (g.importe * 12 / 365) * diasEntre(ini, fin) : 0;
      }
      return { g, imp };
    });
    const total = lineas.reduce((t, l) => t + l.imp, 0);
    const captacion = lineas.filter((l) => l.g.captacion).reduce((t, l) => t + l.imp, 0);
    const porCat: Record<string, { total: number; captacion: number }> = {};
    lineas.forEach((l) => { const c = (porCat[l.g.categoria] ||= { total: 0, captacion: 0 }); c.total += l.imp; if (l.g.captacion) c.captacion += l.imp; });
    return { lineas, total, captacion, porCat };
  }, [gastos, desde, hasta]);
  // ----- Informe consultor: datos automáticos de un mes -----
  const autoInforme = useMemo(() => {
    const diaDe = (iso: string) => { const t = new Date(iso); return Number.isNaN(t.getTime()) ? String(iso).slice(0, 10) : fmtDia.format(t); };
    const PROGRAMA = 300; // a partir de este importe, la compra es un programa (no un producto pequeño)
    // Front end / back end: una venta es back end si la clienta ya había comprado antes un programa.
    const ordenadas = [...ventasPeriodo.agr].sort((a, b) => (a.primero < b.primero ? -1 : 1));
    const yaCliente = new Set<string>();
    const info = new Map<string, { back: boolean; primerCobro: boolean }>();
    const ventasInf = ordenadas.map((c) => {
      const back = yaCliente.has(c.claveCli);
      c.cobros.forEach((id, i) => info.set(id, { back, primerCobro: i === 0 }));
      if (c.valor >= PROGRAMA) yaCliente.add(c.claveCli);
      return { ...c, back, dia: diaDe(c.primero) };
    });
    const ultimoDia = (mm: string) => { const d = new Date(Date.UTC(Number(mm.slice(0, 4)), Number(mm.slice(5, 7)), 0)); return d.toISOString().slice(0, 10); };
    return (mm: string): AutoInforme => {
      const ini = `${mm}-01`, fin = ultimoDia(mm);
      if (ini > hoy) return {};
      const k = sumarK(Array.from(kpiDias.entries()).filter(([d]) => d.startsWith(mm) && d <= hoy).map(([, v]) => v));
      const ads = (k.adsTrafico || 0) + (k.adsDM || 0);
      const r2 = (n: number) => Math.round(n * 100) / 100;
      let cash = 0, feccu = 0, feccp = 0, beccu = 0, beccp = 0;
      cobradas.forEach((v) => {
        if (!diaDe(v.fecha).startsWith(mm)) return;
        const n = netoDe(v); const x = info.get(v.id) || { back: false, primerCobro: true };
        cash += n;
        if (x.back) { if (x.primerCobro) beccu += n; else beccp += n; } else if (x.primerCobro) feccu += n; else feccp += n;
      });
      const delMes = ventasInf.filter((c) => c.dia.startsWith(mm));
      const sinCobro = ventasPeriodo.sinCobroTodas.filter((x) => diaDe(x.primero).startsWith(mm));
      // Gastos apuntados: los puntuales por su fecha; los mensuales, en proporción a los días activos del mes.
      const diasMes = Number(fin.slice(8));
      let gastosOtros = 0, gastosCap = 0;
      gastos.forEach((g) => {
        let imp = 0;
        if (g.tipo === "puntual") imp = g.fecha && g.fecha >= ini && g.fecha <= fin ? g.importe : 0;
        else if (g.desde) {
          const a = g.desde > ini ? g.desde : ini, b = g.hasta && g.hasta < fin ? g.hasta : fin;
          imp = a <= b ? g.importe * ((Number(b.slice(8)) - Number(a.slice(8)) + 1) / diasMes) : 0;
        }
        gastosOtros += imp; if (g.captacion) gastosCap += imp;
      });
      const mesActual = hoy.slice(0, 7);
      const mesAnterior = (() => { const d = new Date(Date.UTC(Number(mesActual.slice(0, 4)), Number(mesActual.slice(5, 7)) - 2, 1)); return d.toISOString().slice(0, 7); })();
      const activas = (datos.clientas?.activas || []).length;
      // Setting: aperturas del embudo diario y agendas del mes por el origen de su conversación.
      let bienv = 0, bienvResp = 0, outbound = 0;
      Object.entries(datos.embudo).forEach(([d, e]) => { if (!d.startsWith(mm) || d > hoy) return; bienv += num(e.ap_b); bienvResp += num(e.ap_b_resp); outbound += num(e.ap_s) + num(e.ap_o); });
      const orig = datos.agendasOrigen?.origen || {};
      const hayOrigen = Boolean(datos.agendasOrigen);
      const porOrigen: Record<string, number> = {};
      const vivas = datos.agendas.filter((a) => a.estado !== "CANCELLED");
      vivas.forEach((a) => { if (a.reservada && diaDe(a.reservada).startsWith(mm)) { const o = orig[a.id] || "sin"; porOrigen[o] = (porOrigen[o] || 0) + 1; } });
      const deOrigen = (o: string) => (hayOrigen ? porOrigen[o] || 0 : null);
      return {
        bienv, bienvResp, inbounds: k.inbound || 0, outbound,
        agBienv: deOrigen("bienvenida"), agInb: deOrigen("inbound"), agOut: deOrigen("outbound"),
        agLmCont: deOrigen("lm_contenido"), agCtaCont: deOrigen("cta_contenido"), agLmHist: deOrigen("lm_historia"), agCtaHist: deOrigen("cta_historia"),
        agendas: k.agendadas || 0, confirmadas: vivas.filter((a) => diaDe(a.fecha).startsWith(mm)).length,
        realizadas: k.tomadas || 0, cerradas: k.ventasLlamada || 0,
        seguidores: k.nuevos == null ? null : k.nuevos,
        inversion: r2(ads),
        incorporaciones: delMes.filter((c) => !c.back && c.valor >= PROGRAMA).length + sinCobro.length,
        facturacion: r2(delMes.reduce((t, c) => t + c.valor, 0) + sinCobro.reduce((t, x) => t + x.valor, 0)),
        cash: r2(cash), feccu: r2(feccu), feccp: r2(feccp), beccu: r2(beccu), beccp: r2(beccp),
        gastos: r2(ads + gastosOtros), gastosAdq: r2(ads + gastosCap),
        activos: (mm === mesActual || mm === mesAnterior) && activas ? activas : null,
        renovaciones: delMes.filter((c) => c.back && c.valor >= PROGRAMA).length,
      };
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ventasPeriodo, kpiDias, cobradas, comisiones, gastos, datos.clientas, datos.embudo, datos.agendas, datos.agendasOrigen, hoy]);
  const [incluirGastos, setIncluirGastos] = useState(true);
  const costeCaptacion = anuncios.gasto + gastosPeriodo.captacion;
  const baseCoste = incluirGastos ? costeCaptacion : anuncios.gasto;
  const gastoTotal = anuncios.gasto + gastosPeriodo.total;
  const cpm = anuncios.impresiones ? (1000 * anuncios.gasto) / anuncios.impresiones : null;
  const diasAnuncios = useMemo(() => serieDias.map((d) => {
    const m = anuncios.porDia.get(d) || { gasto: 0, clics: 0, impresiones: 0 };
    const f = embPorFecha.get(d);
    return { fecha: d, gasto: m.gasto, clics: m.clics, seguidores: igDia[d] == null ? null : num(igDia[d]), bienvenidas: f ? f.b_env : null };
  }), [serieDias, anuncios.porDia, embPorFecha, igDia]);

  // ----- Agenda semanal -----
  const [semana, setSemana] = useState(0);
  const lunesDe = (iso: string) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
  const lunes = sumarDias(lunesDe(hoy), 7 * semana);
  const diasSemana = Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
  const agendaSemana = useMemo(() => datos.agendas
    .filter((a) => { const d = String(a.fecha).slice(0, 10); return d >= lunes && d <= sumarDias(lunes, 6); })
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1))
    .map((a) => ({ ...evaluar(a), cancelada: a.estado === "CANCELLED" })), [datos.agendas, lunes, evaluar]);
  const resSemana = useMemo(() => {
    const act = agendaSemana.filter((l) => !l.cancelada);
    const pas = act.filter((l) => l.pasada);
    return {
      total: act.length, canceladas: agendaSemana.length - act.length, proximas: act.length - pas.length,
      vinieron: pas.filter((l) => l.asistio === "si").length, novinieron: pas.filter((l) => l.asistio === "no").length,
      sinMarcar: pas.filter((l) => !l.asistio || (l.asistio === "si" && !l.vendido)).length,
      vendidas: act.filter((l) => l.vendido === "si").length, facturado: act.reduce((t, l) => t + (l.vendido === "si" ? l.importe || 0 : 0), 0),
    };
  }, [agendaSemana]);
  const DIAS_SEM = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
  const estadoLlamada = (l: (typeof agendaSemana)[number]): [string, Tono] =>
    l.cancelada ? ["Cancelada", "neutro"] : !l.pasada ? ["Próxima", "neutro"] : l.vendido === "si" ? ["Vendida", "ok"] : l.asistio === "si" && l.vendido === "no" ? ["Vino, no compró", "warn"] : l.asistio === "no" ? ["No vino", "bad"] : l.asistio === "si" ? ["Vino · ¿compró?", "warn"] : ["Sin marcar", "warn"];

  // ----- Estudio nocturno -----
  const [estudioSel, setEstudioSel] = useState(0);
  const estudio = datos.estudios?.[estudioSel] || null;
  const [copiado, setCopiado] = useState("");
  const copiar = async (clave: string, texto: string) => { try { await navigator.clipboard.writeText(texto); setCopiado(clave); setTimeout(() => setCopiado(""), 1800); } catch {} };
  const [cuentasTxt, setCuentasTxt] = useState((datos.competidores || []).map((c) => `@${c}`).join("\n"));
  const [msgCuentas, setMsgCuentas] = useState("");
  async function guardarCuentas() {
    setMsgCuentas("Guardando…");
    try {
      const r = await fetch("/api/panel/competidores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cuentas: cuentasTxt.split(/[\s,;]+/).filter(Boolean) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `error ${r.status}`);
      setCuentasTxt(j.cuentas.map((c: string) => `@${c}`).join("\n"));
      setMsgCuentas(`Guardadas ${j.cuentas.length} cuentas. Se leen en la próxima actualización.`);
    } catch (err) { setMsgCuentas(`No se pudo guardar: ${err instanceof Error ? err.message : "error"}`); }
  }

  // ----- Acciones -----
  async function marcar(id: string, cambios: Partial<Resultado>) {
    const prev = resultados[id] || { asistio: "", vendido: "", importe: null };
    const nuevo: Resultado = { ...prev, ...cambios };
    if ((cambios.asistio !== undefined && cambios.asistio !== prev.asistio) || (cambios.vendido !== undefined && cambios.vendido !== prev.vendido)) { if (!("motivo" in cambios)) nuevo.motivo = undefined; }
    if (nuevo.asistio !== "si") { nuevo.vendido = ""; nuevo.importe = null; }
    if (nuevo.vendido !== "si") nuevo.importe = null;
    setResultados((r) => ({ ...r, [id]: nuevo }));
    setError("");
    // «¿Vino?» y «¿Compró?» se guardan solo en el panel. No se tocan en GoHighLevel: cualquier cambio de estado de la cita
    // vuelve a lanzar sus automatizaciones (p. ej. el WhatsApp de «nos vemos el día…»).
    try {
      const r = await fetch("/api/panel/resultados", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...nuevo }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Error");
    } catch (err) {
      setResultados((r) => ({ ...r, [id]: prev }));
      setError(`No se ha guardado: ${err instanceof Error ? err.message : "error"}. Vuelve a intentarlo.`);
    }
  }

  // Cambiar una llamada en GoHighLevel. modo "aviso": lo de GHL va aparte de lo guardado en el panel.
  const [citaOcupada, setCitaOcupada] = useState("");
  const [reprogramando, setReprogramando] = useState<{ id: string; fecha: string } | null>(null);
  async function accionCita(id: string, accion: "cancelar" | "asistio" | "novino" | "pendiente" | "reprogramar", fecha?: string, modo?: "aviso") {
    if (!modo) { setCitaOcupada(id); setError(""); }
    try {
      const r = await fetch("/api/panel/cita", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, accion, fecha }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Error");
      setCambiosCita((c) => ({ ...c, [id]: j.agenda }));
      if (accion === "reprogramar") setReprogramando(null);
    } catch (err) {
      const m = err instanceof Error ? err.message : "error";
      setError(modo ? `Guardado en el panel, pero no en GoHighLevel: ${m}` : `No se ha podido cambiar en GoHighLevel: ${m}`);
    } finally { if (!modo) setCitaOcupada(""); }
  }
  // Agendar una llamada nueva en GoHighLevel.
  const citaVacia = { calendario: "", dia: hoy, hora: "", nombre: "", email: "", telefono: "", instagram: "" };
  const [formCita, setFormCita] = useState<typeof citaVacia | null>(null);
  const [calendariosGhl, setCalendariosGhl] = useState<{ id: string; nombre: string; minutos: number }[]>([]);
  const [huecos, setHuecos] = useState<string[] | null>(null);
  const [errCita, setErrCita] = useState("");
  const [okCita, setOkCita] = useState("");
  const [guardandoCita, setGuardandoCita] = useState(false);
  async function abrirAgendar() {
    setErrCita(""); setOkCita("");
    setFormCita((f) => f || { ...citaVacia });
    try {
      const r = await fetch("/api/panel/cita"); const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Error");
      setCalendariosGhl(j.calendarios || []);
      setFormCita((f) => (f && !f.calendario && j.calendarios?.[0] ? { ...f, calendario: j.calendarios[0].id } : f));
    } catch (err) { setErrCita(`No se pueden leer los calendarios: ${err instanceof Error ? err.message : "error"}`); }
  }
  const calCita = formCita?.calendario, diaCita = formCita?.dia;
  useEffect(() => {
    if (!calCita || !diaCita) return;
    let vivo = true; setHuecos(null);
    fetch(`/api/panel/cita?calendario=${encodeURIComponent(calCita)}&dia=${diaCita}`).then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => { if (!vivo) return; if (!ok) { setErrCita(j.error || "Error"); setHuecos([]); } else setHuecos(j.huecos || []); })
      .catch(() => vivo && setHuecos([]));
    return () => { vivo = false; };
  }, [calCita, diaCita]);
  async function guardarCita(ev: React.FormEvent) {
    ev.preventDefault();
    if (!formCita) return;
    if (!formCita.hora) { setErrCita("Elige la hora."); return; }
    if (!formCita.email.trim() && !formCita.telefono.trim()) { setErrCita("Pon al menos el correo o el teléfono."); return; }
    const fueraDeHueco = !(huecos || []).includes(formCita.hora);
    if (fueraDeHueco && !window.confirm(`Las ${formCita.hora} no aparecen como hueco libre en el calendario. ¿Agendar igualmente?`)) return;
    setGuardandoCita(true); setErrCita("");
    try {
      const r = await fetch("/api/panel/cita", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        accion: "agendar", calendario: formCita.calendario, inicio: `${formCita.dia}T${formCita.hora}`, nombre: formCita.nombre, email: formCita.email, telefono: formCita.telefono, instagram: formCita.instagram, fueraDeHueco }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Error");
      setCitasNuevas((c) => [...c, j.agenda]);
      setOkCita(`Agendada: ${j.agenda.nombre} el ${fechaHora(j.agenda.fecha)}. Ya está en GoHighLevel.`);
      setSemana(Math.round((new Date(`${lunesDe(formCita.dia)}T12:00:00Z`).getTime() - new Date(`${lunesDe(hoy)}T12:00:00Z`).getTime()) / (7 * 864e5)));
      setFormCita(null);
    } catch (err) { setErrCita(`No se ha podido agendar: ${err instanceof Error ? err.message : "error"}`); }
    finally { setGuardandoCita(false); }
  }

  // Horas bloqueadas en GoHighLevel (nadie puede reservarlas).
  const [bloqueos, setBloqueos] = useState<Bloqueo[]>(datosIniciales.bloqueos || []);
  const bloqueoVacio = { calendario: "", dia: hoy, desde: "", hasta: "", titulo: "" };
  const [formBloqueo, setFormBloqueo] = useState<typeof bloqueoVacio | null>(null);
  const [guardandoBloqueo, setGuardandoBloqueo] = useState(false);
  const [errBloqueo, setErrBloqueo] = useState("");
  async function abrirBloqueo() {
    setErrBloqueo(""); setOkCita(""); setFormCita(null);
    setFormBloqueo((f) => f || { ...bloqueoVacio });
    try {
      const r = await fetch("/api/panel/cita"); const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Error");
      setCalendariosGhl(j.calendarios || []);
      setFormBloqueo((f) => (f && !f.calendario && j.calendarios?.[0] ? { ...f, calendario: j.calendarios[0].id } : f));
    } catch (err) { setErrBloqueo(`No se pueden leer los calendarios: ${err instanceof Error ? err.message : "error"}`); }
  }
  async function guardarBloqueo(ev: React.FormEvent) {
    ev.preventDefault();
    if (!formBloqueo) return;
    if (!formBloqueo.desde) { setErrBloqueo("Pon la hora de inicio."); return; }
    if (formBloqueo.hasta && formBloqueo.hasta <= formBloqueo.desde) { setErrBloqueo("La hora de fin tiene que ser después del inicio."); return; }
    setGuardandoBloqueo(true); setErrBloqueo("");
    try {
      const r = await fetch("/api/panel/cita", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        accion: "bloquear", calendario: formBloqueo.calendario, inicio: `${formBloqueo.dia}T${formBloqueo.desde}`, fin: formBloqueo.hasta ? `${formBloqueo.dia}T${formBloqueo.hasta}` : undefined, titulo: formBloqueo.titulo }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Error");
      setBloqueos((b) => [...b.filter((x) => x.id !== j.bloqueo.id), j.bloqueo]);
      setOkCita(`Bloqueada: ${fechaHora(j.bloqueo.inicio)} – ${String(j.bloqueo.fin).slice(11, 16)} (${j.bloqueo.titulo}). Ya está en GoHighLevel.`);
      setSemana(Math.round((new Date(`${lunesDe(formBloqueo.dia)}T12:00:00Z`).getTime() - new Date(`${lunesDe(hoy)}T12:00:00Z`).getTime()) / (7 * 864e5)));
      setFormBloqueo(null);
    } catch (err) { setErrBloqueo(`No se ha podido bloquear: ${err instanceof Error ? err.message : "error"}`); }
    finally { setGuardandoBloqueo(false); }
  }
  async function quitarBloqueo(b: Bloqueo) {
    if (!window.confirm(`¿Quitar el bloqueo «${b.titulo}» del ${fechaHora(b.inicio)}?\n\nEsa hora vuelve a quedar libre en GoHighLevel.`)) return;
    setCitaOcupada(b.id); setError("");
    try {
      const r = await fetch("/api/panel/cita", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "desbloquear", id: b.id }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Error");
      setBloqueos((l) => l.filter((x) => x.id !== b.id));
    } catch (err) { setError(`No se ha podido quitar el bloqueo: ${err instanceof Error ? err.message : "error"}`); }
    finally { setCitaOcupada(""); }
  }

  const cancelarCita = (l: Agenda) => {
    if (window.confirm(`¿Cancelar la llamada de ${l.nombre || "esta persona"} del ${fechaHora(l.fecha)}?\n\nSe cancela en GoHighLevel y se lanzan sus avisos de cancelación.`)) accionCita(l.id, "cancelar");
  };

  const vacio = { fecha: hoyMadrid(), importe: "", neto: "", nombre: "", email: "", producto: "", metodo: "Transferencia", agendaId: "", nota: "" };
  const [formVenta, setFormVenta] = useState<typeof vacio | null>(null);
  const [guardandoVenta, setGuardandoVenta] = useState(false);
  const [errVenta, setErrVenta] = useState("");

  async function guardarVenta(ev: React.FormEvent) {
    ev.preventDefault();
    if (!formVenta) return;
    setGuardandoVenta(true); setErrVenta("");
    const ag = datos.agendas.find((a) => a.id === formVenta.agendaId);
    const cuerpo = { ...formVenta, importe: Number(String(formVenta.importe).replace(",", ".")), nombre: formVenta.nombre || ag?.nombre || "", email: formVenta.email || ag?.email || "" };
    try {
      const r = await fetch("/api/panel/ventas-manuales", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `error ${r.status}`);
      setManuales((m) => [...m, j.venta]);
      setFormVenta(null);
    } catch (err) {
      setErrVenta(err instanceof Error ? err.message : "No se pudo guardar");
    }
    setGuardandoVenta(false);
  }

  async function corregirManual(id: string, cambios: { neto?: number | null; metodo?: string }) {
    try {
      const r = await fetch("/api/panel/ventas-manuales", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...cambios }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `error ${r.status}`);
      setManuales((m) => m.map((x) => (x.id === id ? j.venta : x)));
    } catch (err) { setErrVenta(`No se ha guardado: ${err instanceof Error ? err.message : "error"}`); }
  }

  async function borrarVenta(id: string) {
    const r = await fetch(`/api/panel/ventas-manuales?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (r.ok) setManuales((m) => m.filter((v) => v.id !== id));
  }

  async function actualizar(completo: boolean) {
    setActualizando(completo ? "completa" : "rapida");
    setMsgAct(completo ? "Recalculando todo con los mensajes de Instagram…" : "Actualizando…");
    try {
      const r = await fetch(`/api/panel/actualizar${completo ? "?completo=1" : ""}`, { method: "POST" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.error || `error ${r.status}`);
      window.location.reload();
      return;
    } catch (err) {
      setMsgAct(`No se pudo actualizar: ${err instanceof Error ? err.message : "error"}`);
    }
    setActualizando("");
  }

  const [consul, setConsul] = useState<{ activo: boolean; creado?: string | null; clave?: string }>({ activo: false });
  useEffect(() => { if (!esAdmin) return; fetch("/api/panel/consultoria").then((r) => r.json()).then((j) => setConsul({ activo: Boolean(j.activo), creado: j.creado })).catch(() => null); }, []);
  async function accesoConsul(accion: "generar" | "desactivar") {
    const r = await fetch("/api/panel/consultoria", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) setConsul({ activo: Boolean(j.activo), creado: new Date().toISOString(), clave: j.clave });
    else setError(j.error || "No se pudo cambiar el acceso de la consultoría.");
  }

  // ----- Ofertas clientas (tracker de upsell) -----
  const [ofertas, setOfertas] = useState<Record<string, Oferta>>(datos.ofertas || {});
  const [ofSemana, setOfSemana] = useState(() => lunesDe(hoy));
  const [errOferta, setErrOferta] = useState("");
  const nuevoId = () => `of-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const [activas, setActivas] = useState<string[]>(datos.clientas?.activas || []);
  const reales = useMemo(() => Object.values(ofertas).filter((o) => o.fecha >= ofSemana && o.fecha <= sumarDias(ofSemana, 6)), [ofertas, ofSemana]);
  // Las clientas activas salen siempre; su fila se guarda en cuanto se marca algo.
  const filasSemana = useMemo(() => {
    const pos = new Map(activas.map((n, i) => [n.toLowerCase(), i]));
    const ya = new Set(reales.map((o) => o.clienta.trim().toLowerCase()));
    const fecha = ofSemana <= hoy && hoy <= sumarDias(ofSemana, 6) ? hoy : ofSemana;
    const virtuales: Oferta[] = activas.filter((n) => !ya.has(n.toLowerCase())).map((n) => ({ id: `v-${ofSemana}-${pos.get(n.toLowerCase())}`, clienta: n, fecha, c: ["", "", "", "", "", ""], virtual: true }));
    const orden = (o: Oferta) => pos.get(o.clienta.trim().toLowerCase()) ?? 1e6;
    return [...reales, ...virtuales].sort((a, b) => orden(a) - orden(b) || (a.id < b.id ? -1 : 1));
  }, [reales, activas, ofSemana, hoy]);
  const filasSemanaAnterior = useMemo(() => Object.values(ofertas).filter((o) => o.fecha >= sumarDias(ofSemana, -7) && o.fecha < ofSemana), [ofertas, ofSemana]);
  async function guardarOfertas(filas: Oferta[], previas: Record<string, Oferta | undefined>) {
    setErrOferta("");
    setOfertas((o) => { const n = { ...o }; filas.forEach((f) => { n[f.id] = f; }); return n; });
    try {
      const r = await fetch("/api/panel/ofertas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filas }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Error");
      setOfertas((o) => { const n = { ...o }; (j.filas as Oferta[]).forEach((f) => { n[f.id] = f; }); return n; });
    } catch (err) {
      setOfertas((o) => { const n = { ...o }; filas.forEach((f) => { const p = previas[f.id]; if (p) n[f.id] = p; else delete n[f.id]; }); return n; });
      setErrOferta(`No se ha guardado: ${err instanceof Error ? err.message : "error"}. Vuelve a intentarlo.`);
    }
  }
  const cambiarOferta = (id: string, cambios: Partial<Oferta>) => {
    const prev = ofertas[id];
    if (prev) { guardarOfertas([{ ...prev, ...cambios }], { [id]: prev }); return; }
    const v = filasSemana.find((f) => f.id === id && f.virtual);
    if (v) { const { virtual: _v, ...base } = v; guardarOfertas([{ ...base, id: nuevoId(), ...cambios }], {}); }
  };
  const [editandoActivas, setEditandoActivas] = useState(false);
  const [txtActivas, setTxtActivas] = useState("");
  const [msgActivas, setMsgActivas] = useState("");
  async function guardarActivas() {
    setMsgActivas("Guardando…");
    try {
      const r = await fetch("/api/panel/clientas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nombres: txtActivas }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Error");
      setActivas(j.clientas.activas); setEditandoActivas(false); setMsgActivas(`Guardadas ${j.clientas.activas.length} clientas activas.`);
    } catch (err) { setMsgActivas(`No se ha guardado: ${err instanceof Error ? err.message : "error"}`); }
  }
  const anadirClienta = () => { const f: Oferta = { id: nuevoId(), clienta: "", fecha: ofSemana <= hoy && hoy <= sumarDias(ofSemana, 6) ? hoy : ofSemana, c: ["", "", "", "", "", ""] }; guardarOfertas([f], {}); };
  const copiarSemanaAnterior = () => {
    const ya = new Set(filasSemana.map((f) => f.clienta.trim().toLowerCase()));
    const nombres = Array.from(new Set(filasSemanaAnterior.map((f) => f.clienta.trim()).filter((n) => n && !ya.has(n.toLowerCase()))));
    const fecha = ofSemana <= hoy && hoy <= sumarDias(ofSemana, 6) ? hoy : ofSemana;
    if (nombres.length) guardarOfertas(nombres.map((clienta, i) => ({ id: `${nuevoId()}${i}`, clienta, fecha, c: ["", "", "", "", "", ""] })), {});
  };
  async function borrarOferta(o: Oferta) {
    if (!window.confirm(`¿Borrar la fila de ${o.clienta || "esta clienta"} del ${dia(o.fecha)}?`)) return;
    setOfertas((x) => { const n = { ...x }; delete n[o.id]; return n; });
    try {
      const r = await fetch("/api/panel/ofertas", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: o.id }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Error");
    } catch (err) { setOfertas((x) => ({ ...x, [o.id]: o })); setErrOferta(`No se ha borrado: ${err instanceof Error ? err.message : "error"}`); }
  }
  const nombresClientas = useMemo(() => Array.from(new Set([...activas, ...Object.values(ofertas).map((o) => o.clienta.trim())].filter(Boolean))).sort((a, b) => a.localeCompare(b, "es")), [ofertas, activas]);

  // ----- Equipo y accesos (solo la cuenta principal) -----
  const [equipo, setEquipo] = useState<MiembroEquipo[] | null>(null);
  const [errEquipo, setErrEquipo] = useState("");
  const [claveMostrada, setClaveMostrada] = useState<{ email: string; clave: string } | null>(null);
  const [nuevoMiembro, setNuevoMiembro] = useState({ nombre: "", email: "", areas: ["ofertas"] as string[] });
  useEffect(() => {
    if (pestana !== "equipo" || !esAdmin || equipo) return;
    fetch("/api/panel/equipo").then((r) => r.json().then((j) => ({ ok: r.ok, j }))).then(({ ok, j }) => { if (ok) setEquipo(j.equipo); else setErrEquipo(j.error || "Error"); }).catch(() => setErrEquipo("No hay conexión."));
  }, [pestana, esAdmin, equipo]);
  async function guardarMiembro(cuerpo: Record<string, unknown>, aviso?: string) {
    setErrEquipo("");
    try {
      const r = await fetch("/api/panel/equipo", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "Error");
      setEquipo((e) => { const lista = (e || []).filter((m) => m.email !== j.miembro.email); return [...lista, j.miembro].sort((a, b) => a.creado.localeCompare(b.creado)); });
      if (j.clave) setClaveMostrada({ email: j.miembro.email, clave: j.clave });
      if (aviso) setMsgAct(aviso);
      return true;
    } catch (err) { setErrEquipo(`No se ha guardado: ${err instanceof Error ? err.message : "error"}`); return false; }
  }
  async function borrarMiembro(m: MiembroEquipo) {
    if (!window.confirm(`¿Quitar el acceso a ${m.nombre || m.email}? Se cierra su sesión y tendrás que volver a darle de alta si quiere entrar.`)) return;
    const r = await fetch("/api/panel/equipo", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: m.email }) });
    if (r.ok) setEquipo((e) => (e || []).filter((x) => x.email !== m.email)); else setErrEquipo("No se ha podido quitar el acceso.");
  }

  async function salir() {
    await fetch("/api/panel/logout", { method: "POST" });
    window.location.href = "/panel-fcd/entrar";
  }

  const pasadas = llamadas.filter((l) => l.pasada).sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
  const proximas = llamadas.filter((l) => !l.pasada).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  // Origen de las conversaciones del periodo, sacado de los mensajes de Instagram (embudo diario).
  const origenesPeriodo = ORIGENES.map(([o, nombre]) => ({ origen: nombre,
    conversaciones: diasEmbudo.reduce((t, d) => t + num(d[`${o}_entran`]), 0),
    responden: diasEmbudo.reduce((t, d) => t + num(d[`${o}_conversan`]), 0) })).filter((o) => o.conversaciones > 0).sort((a, b) => b.conversaciones - a.conversaciones);
  const maxOrigen = Math.max(1, ...origenesPeriodo.map((o) => o.conversaciones));
  const pendientes = ventas.sinMarcar + ventas.ventaSinMarcar;

  // ----- Bloques reutilizables -----
  const bloqueCuello = (
    <div className={`pn-cuello tono-${cuello?.tono || "neutro"}`}>
      <span className="pn-cuello-eti">Cuello de botella {nombrePeriodo}</span>
      {cuello ? (
        <>
          <strong>{cuello.nombre}</strong>
          <p>Solo el <b>{pct(cuello.tasa)}</b> pasa este paso (objetivo {cuello.obj}%). Se quedan por el camino <b>{int(cuello.perdidas)}</b> personas de {int(cuello.de)}.</p>
          <button type="button" className="pn-link" onClick={() => irA("embudo")}>Ver el embudo completo →</button>
          {datos.estudios?.length > 0 && <button type="button" className="pn-link" onClick={() => irA("estudio")}>Ver propuestas para romperlo →</button>}
        </>
      ) : <p>Aún no hay datos suficientes en este periodo.</p>}
    </div>
  );

  // ----- Embudo interactivo -----
  const capas = [{ id: "entran", nombre: "Entran", n: e.entran }, ...pasos.map((p) => ({ id: p.id, nombre: p.nombre, n: p.a }))];
  const anchoCapa = (n: number) => 24 + 76 * Math.pow(Math.max(0, n) / Math.max(1, e.entran), 0.45);
  const COLORES_CAPA = ["#1d1d20", "#5b2e30", "#97403c", "#c94e46", "#e8564d", "#ef7d72", "#f5a69d"];
  const sel = pasos.find((p) => p.id === (pasoSel || cuello?.id || "responden")) || pasos[0];
  const vistaEmbudo = (
    <div className="pn-fun">
      {capas.map((c, i) => {
        const w = anchoCapa(c.n), w2 = i < capas.length - 1 ? anchoCapa(capas[i + 1].n) : w * 0.85;
        const inset = Math.max(0, ((w - Math.min(w, w2)) / 2 / w) * 100);
        const p = i > 0 ? pasos[i - 1] : null;
        return (
          <div key={c.id} className="pn-fun-fila">
            {p && (
              <button type="button" className={`pn-fun-drop tono-${p.tono}${sel?.id === p.id ? " is-sel" : ""}`} onClick={() => setPasoSel(p.id)} aria-pressed={sel?.id === p.id}>
                <span className="pn-fun-drop-pasa">↓ pasa el {pct(p.tasa)}</span>
                <span className="pn-fun-drop-pierde">se pierden <b>{int(p.perdidas)}</b>{p.tasa != null && ` (${100 - p.tasa}%)`}</span>
                <small>objetivo {p.obj}%{cuello?.id === p.id ? " · cuello de botella" : ""}</small>
              </button>
            )}
            <button type="button" className={`pn-fun-capa${sel && (sel.id === c.id || (i === 0 && sel.id === "responden")) ? " is-sel" : ""}`}
              style={{ width: `${w}%`, background: COLORES_CAPA[i], clipPath: `polygon(0 0, 100% 0, ${100 - inset}% 100%, ${inset}% 100%)` }}
              onClick={() => setPasoSel(i === 0 ? "responden" : c.id)} aria-label={`${c.nombre}: ${int(c.n)}`}>
              <span>{c.nombre}</span><b>{int(c.n)}</b>
            </button>
          </div>
        );
      })}
      {e.facturacion > 0 && <p className="pn-sub pn-fun-pie">Facturación de estas personas: <b>{eur(e.facturacion)}</b></p>}
    </div>
  );

  const conAgendaIds = new Set(datos.agendas.filter((a) => a.estado !== "CANCELLED").map((a) => a.contacto));
  const igLink = (u: string) => (u ? <a href={`https://instagram.com/${u}`} target="_blank" rel="noopener noreferrer">@{u}</a> : <span className="pn-sub">sin usuario</span>);
  const bloqueParada = (d: DetPerdida, total: number, sinContestar: typeof pdAgg.sinContestar) => {
    const est = d.estado, tot = (est.curso || 0) + (est.persona || 0) + (est.setter || 0);
    const cats = Object.entries(d.cat).sort((a, b) => b[1] - a[1]);
    const maxCat = Math.max(1, ...cats.map((x) => x[1]));
    const turnos = ["1", "2", "3", "4-5", "6+"].map((k) => [k, d.turnos[k] || 0] as const);
    const maxT = Math.max(1, ...turnos.map((x) => x[1]));
    if (!tot) return <p className="pn-sub">El detalle se calcula en la próxima actualización completa (cada hora). Personas en este paso: {int(total)}.</p>;
    return (
      <>
        <h4>Quién dejó de contestar</h4>
        <FilaBarra etiqueta="Dejaron de contestarnos ellas" valor={est.persona || 0} max={tot} derecha={`${int(est.persona)} · ${pct(ratio(est.persona || 0, tot))}`} />
        <FilaBarra etiqueta="Les dejamos sin contestar nosotros" valor={est.setter || 0} max={tot} tono={(est.setter || 0) > 0 ? "bad" : "ok"} derecha={`${int(est.setter)} · ${pct(ratio(est.setter || 0, tot))}`} sub={(est.setter || 0) > 0 ? "Su último mensaje lleva más de 24 h sin respuesta. Son las más fáciles de recuperar: abajo tienes la lista." : undefined} />
        <FilaBarra etiqueta="Siguen hablando (menos de 24 h)" valor={est.curso || 0} max={tot} derecha={`${int(est.curso)} · ${pct(ratio(est.curso || 0, tot))}`} sub="Aún no se pueden dar por perdidas." />
        {cats.length > 0 && (
          <>
            <h4>Después de qué mensaje del setter se callan</h4>
            {cats.map(([k, v]) => (
              <details key={k} className="pn-fun-cat">
                <summary><FilaBarra etiqueta={CAT_PREGUNTA[k] || k} valor={v} max={maxCat} tono={k === cats[0][0] ? "bad" : "neutro"} derecha={`${int(v)} · ${pct(ratio(v, est.persona || 0))}`} /></summary>
                {(d.ej[k] || []).length > 0 && <ul>{(d.ej[k] || []).map((x) => <li key={x}>«{x}»</li>)}</ul>}
              </details>
            ))}
            <p className="pn-sub">Pincha en cada fila para ver ejemplos del mensaje exacto.</p>
          </>
        )}
        <h4>Cuántas veces respondieron antes de pararse</h4>
        <div className="pn-fun-turnos">
          {turnos.map(([k, v]) => (
            <div key={k}><div className="pn-fun-turno-barra"><div style={{ height: `${(100 * v) / maxT}%` }} /></div><b>{int(v)}</b><small>{k === "1" ? "1 vez" : `${k} veces`}</small></div>
          ))}
        </div>
        {sinContestar.length > 0 && (
          <>
            <h4>Escríbeles hoy: se quedaron sin respuesta</h4>
            <ul className="pn-fun-lista">
              {sinContestar.slice(0, 25).map((x) => <li key={x.c}>{igLink(x.u)} <span className="pn-sub">· hace {x.h >= 48 ? `${Math.round(x.h / 24)} días` : `${x.h} h`}</span><q>{x.ult}</q></li>)}
            </ul>
          </>
        )}
      </>
    );
  };

  const llamadasPasadas = llamadas.filter((l) => l.pasada);
  const antelacion = (l: { fecha: string; reservada: string }) => { const d = Math.round((new Date(l.fecha).getTime() - new Date(l.reservada).getTime()) / 864e5); return d < 1 ? "El mismo día" : d <= 2 ? "1-2 días antes" : d <= 6 ? "3-6 días antes" : "7 días o más"; };
  const grupoTasa = <T,>(lista: T[], clave: (x: T) => string, ok: (x: T) => boolean, orden: string[]) => orden.map((k) => { const g = lista.filter((x) => clave(x) === k); return { k, n: g.length, ok: g.filter(ok).length }; }).filter((x) => x.n > 0);

  let detalleEmbudo: React.ReactNode = null;
  if (sel) {
    const cab = (
      <div className={`pn-fun-det-cab tono-${sel.tono}`}>
        <span className="pn-cuello-eti">{capas[pasos.indexOf(sel)].nombre} → {sel.nombre}{cuello?.id === sel.id ? " · cuello de botella" : ""}</span>
        <strong>Se pierden {int(sel.perdidas)} de {int(sel.de)} ({sel.tasa == null ? "—" : `${100 - sel.tasa}%`})</strong>
        <p>Pasa el <b>{pct(sel.tasa)}</b>; el objetivo es el {sel.obj}%.{sel.tasa != null && sel.tasa < sel.obj && sel.de > 0 ? ` Llegar al objetivo serían ${int(Math.round((sel.obj * sel.de) / 100) - sel.a)} personas más en este paso.` : ""}</p>
      </div>
    );
    let cuerpo: React.ReactNode = null;
    if (sel.id === "responden") {
      const filasF = FRANJAS.map((f) => ({ f, n: pdAgg.franja[f] || 0, perd: pdAgg.perdFranja[f] || 0 })).filter((x) => x.n > 0);
      const perdTot = pdAgg.seg + pdAgg.sinSeg;
      cuerpo = (
        <>
          <h4>Por dónde entraron</h4>
          {porOrigen.filter((r) => r.entran > 0).map((r) => (
            <FilaBarra key={r.o} etiqueta={r.n} valor={Math.max(0, r.entran - r.conversan)} max={Math.max(1, ...porOrigen.map((x) => x.entran - x.conversan))} tono={tonoObjetivo(ratio(r.conversan, r.entran), OBJETIVOS.responden)}
              derecha={`no responden ${int(Math.max(0, r.entran - r.conversan))}`} sub={`responde el ${pct(ratio(r.conversan, r.entran))} (${int(r.conversan)} de ${int(r.entran)})`} />
          ))}
          {filasF.length > 0 && (
            <>
              <h4>Según la hora de nuestro primer mensaje</h4>
              {filasF.map((x) => { const t = ratio(x.n - x.perd, x.n); return (
                <FilaBarra key={x.f} etiqueta={`${x.f} h`} valor={x.n - x.perd} max={Math.max(1, ...filasF.map((y) => y.n - y.perd))} tono={x.n < 30 ? "neutro" : tonoObjetivo(t, OBJETIVOS.responden)} derecha={`responde el ${pct(t)}`} sub={`${int(x.n - x.perd)} de ${int(x.n)} envíos${x.n < 30 ? " · pocos casos" : ""}`} />
              ); })}
              <p className="pn-sub">Solo bienvenidas y mensajes a seguidoras. Con menos de 30 envíos en una franja, el porcentaje no es fiable.</p>
            </>
          )}
          {perdTot > 0 && (
            <>
              <h4>¿Recibieron un segundo mensaje?</h4>
              <FilaBarra etiqueta="No: solo el primer mensaje" valor={pdAgg.sinSeg} max={perdTot} tono={pdAgg.sinSeg / perdTot > 0.8 ? "bad" : "neutro"} derecha={`${int(pdAgg.sinSeg)} · ${pct(ratio(pdAgg.sinSeg, perdTot))}`} />
              <FilaBarra etiqueta="Sí, y tampoco respondieron" valor={pdAgg.seg} max={perdTot} derecha={`${int(pdAgg.seg)} · ${pct(ratio(pdAgg.seg, perdTot))}`} />
            </>
          )}
          <button type="button" className="pn-link" onClick={() => irA("captacion")}>Ver cada plantilla de primer mensaje en Captación →</button>
        </>
      );
    } else if (sel.id === "final") {
      cuerpo = bloqueParada(pdAgg.p2, sel.perdidas, pdAgg.sinContestar);
    } else if (sel.id === "datos") {
      cuerpo = bloqueParada(pdAgg.p3, sel.perdidas, []);
    } else if (sel.id === "agendan") {
      const sinAgenda = pdAgg.datos.filter((x) => !conAgendaIds.has(x.c));
      cuerpo = (
        <>
          <h4>Dieron sus datos y no han reservado la llamada ({int(sinAgenda.length)})</h4>
          {sinAgenda.length ? <ul className="pn-fun-lista">{sinAgenda.slice(0, 40).map((x) => <li key={x.c}>{igLink(x.u)} <span className="pn-sub">· entró el {dia(x.dia)}</span></li>)}</ul> : <p className="pn-sub">Nadie en este periodo (o se calcula en la próxima actualización).</p>}
          <p className="pn-sub">Son las más calientes del embudo: ya han dado su correo. Un mensaje o un audio con el enlace del calendario suele bastar.</p>
        </>
      );
    } else if (sel.id === "vienen") {
      const conMarca = llamadasPasadas.filter((l) => l.asistio === "si" || l.asistio === "no");
      const porAnt = grupoTasa(conMarca, antelacion, (l) => l.asistio === "si", ["El mismo día", "1-2 días antes", "3-6 días antes", "7 días o más"]);
      const porHora = grupoTasa(conMarca, (l) => franjaHora(l.fecha), (l) => l.asistio === "si", FRANJAS);
      const porSetter = grupoTasa(conMarca, (l) => (l.setter === "sí" ? "La agendó el setter" : "Reservó por su cuenta"), (l) => l.asistio === "si", ["La agendó el setter", "Reservó por su cuenta"]);
      const noVinieron = conMarca.filter((l) => l.asistio === "no");
      const filas = (g: { k: string; n: number; ok: number }[]) => g.map((x) => <FilaBarra key={x.k} etiqueta={x.k} valor={x.ok} max={Math.max(1, ...g.map((y) => y.n))} tono={x.n < 5 ? "neutro" : tonoObjetivo(ratio(x.ok, x.n), OBJETIVOS.vienen)} derecha={`vienen ${pct(ratio(x.ok, x.n))}`} sub={`${int(x.ok)} de ${int(x.n)}${x.n < 5 ? " · pocos casos" : ""}`} />);
      cuerpo = (
        <>
          <p className="pn-sub">Llamadas pasadas del periodo que tienen marcado si vino o no: {int(conMarca.length)}.</p>
          <h4>Según cuánto antes reservaron</h4>{filas(porAnt)}
          <h4>Según la hora de la llamada</h4>{filas(porHora)}
          <h4>Según quién la agendó</h4>{filas(porSetter)}
          {noVinieron.length > 0 && <><h4>No vinieron</h4><ul className="pn-fun-lista">{noVinieron.map((l) => <li key={l.id}><b>{l.nombre || "Sin nombre"}</b> {l.instagram && igLink(l.instagram)} <span className="pn-sub">· {fechaHora(l.fecha)} · reservó {antelacion(l).toLowerCase()}</span></li>)}</ul></>}
        </>
      );
    } else if (sel.id === "compran") {
      const vinieron = llamadasPasadas.filter((l) => l.asistio === "si");
      const marcadas = vinieron.filter((l) => l.vendido === "si" || l.vendido === "no");
      const porSetter = grupoTasa(marcadas, (l) => (l.setter === "sí" ? "La agendó el setter" : "Reservó por su cuenta"), (l) => l.vendido === "si", ["La agendó el setter", "Reservó por su cuenta"]);
      const porAnt = grupoTasa(marcadas, antelacion, (l) => l.vendido === "si", ["El mismo día", "1-2 días antes", "3-6 días antes", "7 días o más"]);
      const noCompraron = marcadas.filter((l) => l.vendido === "no");
      const sinMarcar = vinieron.filter((l) => !l.vendido);
      const filas = (g: { k: string; n: number; ok: number }[]) => g.map((x) => <FilaBarra key={x.k} etiqueta={x.k} valor={x.ok} max={Math.max(1, ...g.map((y) => y.n))} tono={x.n < 5 ? "neutro" : tonoObjetivo(ratio(x.ok, x.n), OBJETIVOS.compran)} derecha={`compran ${pct(ratio(x.ok, x.n))}`} sub={`${int(x.ok)} de ${int(x.n)}${x.n < 5 ? " · pocos casos" : ""}`} />);
      cuerpo = (
        <>
          <p className="pn-sub">Llamadas del periodo en las que la persona vino: {int(vinieron.length)}{sinMarcar.length ? ` (${int(sinMarcar.length)} sin marcar si compró)` : ""}.</p>
          <h4>Según quién la agendó</h4>{filas(porSetter)}
          <h4>Según cuánto antes reservaron</h4>{filas(porAnt)}
          {noCompraron.length > 0 && <><h4>Vinieron y no compraron (seguimiento)</h4><ul className="pn-fun-lista">{noCompraron.map((l) => <li key={l.id}><b>{l.nombre || "Sin nombre"}</b> {l.instagram && igLink(l.instagram)} <span className="pn-sub">· {fechaHora(l.fecha)}</span></li>)}</ul></>}
        </>
      );
    }
    detalleEmbudo = <>{cab}<div className="pn-fun-det-cuerpo">{cuerpo}</div></>;
  }

  // ----- Tareas: lo pendiente, sacado de los datos -----
  type Tarea = { id: string; tipo: "Llamadas" | "Mensajes" | "Ventas"; titulo: string; detalle?: React.ReactNode; vence: string; prioridad: "Alta" | "Media" | "Baja"; agenda?: ReturnType<typeof evaluar> };
  const hace30 = sumarDias(hoy, -30), hace21 = sumarDias(hoy, -21), en7 = sumarDias(hoy, 7);
  const tareas: Tarea[] = [];
  datos.agendas.filter((a) => a.estado !== "CANCELLED" && String(a.fecha).slice(0, 10) >= hace30 && String(a.fecha).slice(0, 10) <= en7).forEach((a) => {
    const l = evaluar(a); const d = String(a.fecha).slice(0, 10); const quien = a.nombre || "sin nombre";
    if (!l.pasada) tareas.push({ id: `llamada:${a.id}`, tipo: "Llamadas", titulo: `Llamada con ${quien} a las ${String(a.fecha).slice(11, 16)}`, detalle: a.instagram ? igLink(a.instagram) : undefined, vence: d, prioridad: "Media" });
    else if (!l.asistio || (l.asistio === "si" && !l.vendido)) tareas.push({ id: `marcar:${a.id}`, tipo: "Llamadas", titulo: `Marcar cómo fue la llamada con ${quien}`, detalle: `Fue el ${dia(d)}`, vence: d, prioridad: "Alta", agenda: l });
    else if (l.asistio === "no") tareas.push({ id: `reagendar:${a.id}`, tipo: "Llamadas", titulo: `Reagendar a ${quien} (no vino)`, detalle: a.instagram ? igLink(a.instagram) : a.telefono || undefined, vence: sumarDias(d, 1), prioridad: "Media" });
    else if (l.vendido === "no") tareas.push({ id: `seguimiento:${a.id}`, tipo: "Ventas", titulo: `Seguimiento a ${quien} (vino y no compró)`, detalle: a.instagram ? igLink(a.instagram) : a.telefono || undefined, vence: sumarDias(d, 3), prioridad: "Media" });
  });
  const vistosT = new Set<string>();
  Object.values(datos.embudo).filter((d) => d.fecha >= hace21 && d.pd).forEach((d) => ORIGENES.forEach(([o]) => {
    const p = d.pd?.[o]; if (!p) return;
    (p.sin_contestar || []).forEach((x) => { if (vistosT.has(x.c)) return; vistosT.add(x.c); tareas.push({ id: `responder:${x.c}`, tipo: "Mensajes", titulo: `Responder a ${x.u ? `@${x.u}` : "una conversación"}: se quedó sin respuesta`, detalle: <>{x.u && igLink(x.u)} <q>{x.ult}</q></>, vence: sumarDias(hoy, -Math.max(1, Math.round(x.h / 24))), prioridad: "Alta" }); });
    (p.datos || []).forEach((x) => { if (conAgendaIds.has(x.c) || vistosT.has(`d${x.c}`)) return; vistosT.add(`d${x.c}`); tareas.push({ id: `agenda:${x.c}`, tipo: "Mensajes", titulo: `Enviar el enlace del calendario a ${x.u ? `@${x.u}` : "una persona"}: dio sus datos y no agendó`, detalle: x.u ? igLink(x.u) : undefined, vence: sumarDias(d.fecha, 1), prioridad: "Alta" }); });
  }));
  ventasPeriodo.nuevas.filter((c) => c.pendiente > 0).forEach((c) => tareas.push({ id: `cobro:${c.clave}`, tipo: "Ventas", titulo: `Revisar el cobro pendiente de ${c.nombre || c.email || "una clienta"} (${eur(c.pendiente)})`, detalle: c.fuente.startsWith("estimado") ? `Valor ${c.fuente}: confírmalo en Llamadas y ventas` : undefined, vence: hoy, prioridad: "Baja" }));
  const [hechas, setHechas] = useState<Record<string, string>>(datos.tareasHechas || {});
  const [filtroTarea, setFiltroTarea] = useState<"Todas" | Tarea["tipo"]>("Todas");
  const tareasAbiertas = tareas.filter((t) => !hechas[t.id] && t.vence <= hoy).length;
  async function marcarTarea(id: string, hecha: boolean) {
    const prev = hechas;
    setHechas((h) => { const n = { ...h }; if (hecha) n[id] = new Date().toISOString(); else delete n[id]; return n; });
    try { const r = await fetch("/api/panel/tareas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, hecha }) }); if (!r.ok) throw new Error(); }
    catch { setHechas(prev); setError("No se ha podido guardar la tarea. Vuelve a intentarlo."); }
  }

  // ----- Rentabilidad por cohorte: seguidoras que entran cada día → responden → llamada → venta -----
  const [rentOrigen, setRentOrigen] = useState<"nuevas" | "todas">("nuevas");
  const [rentVista, setRentVista] = useState<"semana" | "dia">("semana");
  const resultadoPorContacto = new Map<string, { agenda: boolean; vino: boolean; venta: boolean; importe: number }>();
  datos.agendas.filter((a) => a.estado !== "CANCELLED").forEach((a) => {
    const l = evaluar(a); const r = resultadoPorContacto.get(a.contacto) || { agenda: false, vino: false, venta: false, importe: 0 };
    r.agenda = true; if (l.asistio === "si") r.vino = true; if (l.vendido === "si") { r.venta = true; r.importe += l.importe || 0; }
    resultadoPorContacto.set(a.contacto, r);
  });
  const gastoPorDia = new Map<string, number>();
  const gastoCampDia = new Map<string, Map<string, number>>();
  (datos.anuncios?.filas || []).forEach((f) => {
    gastoPorDia.set(f.fecha, (gastoPorDia.get(f.fecha) || 0) + f.gasto);
    const m = gastoCampDia.get(f.fecha) || new Map<string, number>(); m.set(f.campana, (m.get(f.campana) || 0) + f.gasto); gastoCampDia.set(f.fecha, m);
  });
  const orsRent: Origen[] = rentOrigen === "nuevas" ? ["bienvenida"] : ORIGENES.map((o) => o[0]);
  type FilaRent = { clave: string; desde: string; hasta: string; gasto: number; seguidoras: number; contactadas: number; responden: number; agendan: number; vienen: number; compran: number; facturacion: number; madura: boolean };
  const filasRentDia: FilaRent[] = serieDias.map((d) => {
    const doc = datos.embudo[d];
    const ids = new Set<string>(); orsRent.forEach((o) => (doc?.ids?.[o] || []).forEach((x) => ids.add(x)));
    let agendan = 0, vienen = 0, compran = 0, facturacion = 0;
    ids.forEach((c) => { const r = resultadoPorContacto.get(c); if (!r) return; if (r.agenda) agendan++; if (r.vino) vienen++; if (r.venta) { compran++; facturacion += r.importe; } });
    return {
      clave: d, desde: d, hasta: d, gasto: gastoPorDia.get(d) || 0, seguidoras: num(datos.instagram?.seguidores_dia?.[d]),
      contactadas: orsRent.reduce((t, o) => t + num(doc?.[`${o}_entran`]), 0), responden: orsRent.reduce((t, o) => t + num(doc?.[`${o}_conversan`]), 0),
      agendan, vienen, compran, facturacion, madura: d <= sumarDias(hoy, -14),
    };
  });
  const lunesDeR = (iso: string) => { const x = new Date(`${iso}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x.toISOString().slice(0, 10); };
  const filasRent: FilaRent[] = rentVista === "dia" ? filasRentDia : Array.from(filasRentDia.reduce((m, f) => {
    const k = lunesDeR(f.desde); const g = m.get(k) || { ...f, clave: k, desde: f.desde, hasta: f.hasta, gasto: 0, seguidoras: 0, contactadas: 0, responden: 0, agendan: 0, vienen: 0, compran: 0, facturacion: 0, madura: true };
    g.hasta = f.hasta; g.gasto += f.gasto; g.seguidoras += f.seguidoras; g.contactadas += f.contactadas; g.responden += f.responden; g.agendan += f.agendan; g.vienen += f.vienen; g.compran += f.compran; g.facturacion += f.facturacion; g.madura = g.madura && f.madura;
    m.set(k, g); return m;
  }, new Map<string, FilaRent>()).values());
  const totRent = filasRentDia.reduce((t, f) => ({ gasto: t.gasto + f.gasto, seguidoras: t.seguidoras + f.seguidoras, contactadas: t.contactadas + f.contactadas, responden: t.responden + f.responden, agendan: t.agendan + f.agendan, vienen: t.vienen + f.vienen, compran: t.compran + f.compran, facturacion: t.facturacion + f.facturacion }), { gasto: 0, seguidoras: 0, contactadas: 0, responden: 0, agendan: 0, vienen: 0, compran: 0, facturacion: 0 });
  const veredicto = (f: { gasto: number; facturacion: number; madura?: boolean }): [string, Tono] => {
    if (!f.gasto) return ["sin gasto", "neutro"];
    const r = f.facturacion / f.gasto;
    if (r >= 3) return [`rentable · ${r.toLocaleString("es-ES", { maximumFractionDigits: 1 })}x`, "ok"];
    if (f.madura === false) return [`madurando · ${r.toLocaleString("es-ES", { maximumFractionDigits: 1 })}x`, "neutro"];
    if (r >= 1) return [`justo · ${r.toLocaleString("es-ES", { maximumFractionDigits: 1 })}x`, "warn"];
    return [`no rentable · ${r.toLocaleString("es-ES", { maximumFractionDigits: 1 })}x`, "bad"];
  };
  // Estimación por campaña: los resultados de cada día se reparten según el gasto de cada campaña ese día.
  const rentCampanas = Array.from(filasRentDia.reduce((m, f) => {
    const camp = gastoCampDia.get(f.desde); if (!camp || !f.gasto) return m;
    camp.forEach((g, c) => {
      const p = g / f.gasto; const x = m.get(c) || { campana: c, gasto: 0, seguidoras: 0, responden: 0, agendan: 0, compran: 0, facturacion: 0 };
      x.gasto += g; x.seguidoras += f.seguidoras * p; x.responden += f.responden * p; x.agendan += f.agendan * p; x.compran += f.compran * p; x.facturacion += f.facturacion * p; m.set(c, x);
    });
    return m;
  }, new Map<string, { campana: string; gasto: number; seguidoras: number; responden: number; agendan: number; compran: number; facturacion: number }>()).values()).filter((c) => c.gasto > 0).sort((a, b) => b.gasto - a.gasto);

  // ----- Recorrido de cada persona: desde que entra hasta que compra -----
  const [recFiltro, setRecFiltro] = useState(0);
  const [recBusca, setRecBusca] = useState("");
  const [recOrigen, setRecOrigen] = useState<"todas" | Origen>("todas");
  const [recAbierto, setRecAbierto] = useState("");
  const [recMas, setRecMas] = useState(150);
  const agendasPorContacto = new Map<string, Agenda[]>();
  datos.agendas.forEach((a) => { if (!a.contacto) return; agendasPorContacto.set(a.contacto, [...(agendasPorContacto.get(a.contacto) || []), a]); });
  const ETAPAS = ["Entró", "Respondió", "Llegó al final", "Dio sus datos", "Agendó llamada", "Vino", "Compró"];
  const recorridosLista = Object.entries(datos.recorridos || {}).filter(([, r]) => String(r.entrada).slice(0, 10) >= desde && String(r.entrada).slice(0, 10) <= tope).map(([id, r]) => {
    const ags = (agendasPorContacto.get(id) || []).slice().sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const ag = ags.find((a) => a.estado !== "CANCELLED") || ags[0];
    const l = ag ? evaluar(ag) : null;
    const venta = Boolean(l && l.vendido === "si");
    const cobro = venta && ag ? cobradas.filter((v) => (v.agendaId === ag.id || (ag.email && v.email === String(ag.email).toLowerCase())) && v.fecha >= String(ag.fecha).slice(0, 10)).sort((a, b) => (a.fecha < b.fecha ? -1 : 1))[0] : undefined;
    const etapa = venta ? 6 : l?.asistio === "si" ? 5 : ag && ag.estado !== "CANCELLED" ? 4 : r.datos ? 3 : r.final ? 2 : r.respondio ? 1 : 0;
    return { id, ...r, ag, l, cancelada: Boolean(ag && ag.estado === "CANCELLED"), venta, importe: venta ? l?.importe || 0 : 0, fechaCompra: cobro?.fecha || (venta ? ag?.fecha : undefined), etapa, nombre: ag?.nombre || "" };
  }).sort((a, b) => (a.entrada < b.entrada ? 1 : -1));
  const captionPorPost = new Map(datos.publicaciones.map((p) => [p.codigo, p.texto]));
  const temaRec = (r: (typeof recorridosLista)[number]) => r.tema || (r.post ? temaDeTexto(captionPorPost.get(r.post) || "") : null) || "Sin identificar";
  // Gasto en anuncios por tema (según el nombre de la campaña, del anuncio y su texto) en el periodo.
  const temaAnuncio = (f: { anuncio_id: string; campana: string; anuncio: string }) => temaDeTexto(`${f.campana} ${f.anuncio} ${datos.creativos?.anuncios?.[f.anuncio_id]?.texto || ""}`) || "Sin identificar";
  const gastoPorTema = new Map<string, number>(); const anunciosPorTema = new Map<string, Set<string>>();
  (datos.anuncios?.filas || []).filter((f) => f.fecha >= desde && f.fecha <= hasta).forEach((f) => { const t = temaAnuncio(f); gastoPorTema.set(t, (gastoPorTema.get(t) || 0) + f.gasto); if (f.gasto > 0) { const st = anunciosPorTema.get(t) || new Set<string>(); st.add(f.campana); anunciosPorTema.set(t, st); } });
  const porTema = Array.from(recorridosLista.reduce((m, r) => {
    const t = temaRec(r); const x = m.get(t) || { tema: t, entraron: 0, respondieron: 0, agendaron: 0, vinieron: 0, compraron: 0, facturado: 0, dicenVideo: 0 };
    x.entraron++; if (r.respondio) x.respondieron++; if (r.ag && !r.cancelada) x.agendaron++; if (r.l?.asistio === "si") x.vinieron++; if (r.venta) { x.compraron++; x.facturado += r.importe; }
    if (r.temaFuente === "dice que vio un vídeo" || r.temaFuente === "comentó en un reel") x.dicenVideo++;
    m.set(t, x); return m;
  }, new Map<string, { tema: string; entraron: number; respondieron: number; agendaron: number; vinieron: number; compraron: number; facturado: number; dicenVideo: number }>()).values())
    .map((x) => ({ ...x, gasto: gastoPorTema.get(x.tema) || 0, campanas: Array.from(anunciosPorTema.get(x.tema) || []) }))
    .sort((a, b) => (a.tema === "Sin identificar" ? 1 : b.tema === "Sin identificar" ? -1 : b.facturado - a.facturado || b.agendaron - a.agendaron || b.entraron - a.entraron));
  const consejoTema = (x: (typeof porTema)[number]): [string, Tono] => {
    if (x.tema === "Sin identificar") return ["—", "neutro"];
    if (x.compraron && (!x.gasto || x.facturado / x.gasto >= 3)) return ["Potenciar: sube presupuesto o haz más contenido así", "ok"];
    if (x.compraron) return ["Mantener y vigilar", "warn"];
    if (x.agendaron) return ["Trae llamadas: dale tiempo", "warn"];
    if (x.gasto > 100 && x.entraron > 20) return ["Revisar: gasta y no trae llamadas", "bad"];
    return ["Pocos datos aún", "neutro"];
  };
  const recFiltrados = recorridosLista.filter((r) => r.etapa >= recFiltro && (recOrigen === "todas" || r.origen === recOrigen) && (!recBusca || `${r.u} ${r.nombre}`.toLowerCase().includes(recBusca.toLowerCase())));
  const recCuenta = ETAPAS.map((_, i) => recorridosLista.filter((r) => (recOrigen === "todas" || r.origen === recOrigen) && r.etapa >= i).length);
  const mediana = (xs: number[]) => { const v = xs.filter((x) => Number.isFinite(x) && x >= 0).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
  const horasEntre = (a?: string, b?: string) => (a && b ? (new Date(b).getTime() - new Date(a).getTime()) / 36e5 : NaN);
  const recTiempos = {
    responde: mediana(recorridosLista.map((r) => horasEntre(r.entrada, r.respondio))),
    agenda: mediana(recorridosLista.filter((r) => r.ag && r.respondio).map((r) => horasEntre(r.respondio, r.ag!.reservada))),
    llamada: mediana(recorridosLista.filter((r) => r.ag).map((r) => horasEntre(r.ag!.reservada, r.ag!.fecha))),
    compra: mediana(recorridosLista.filter((r) => r.venta && r.ag).map((r) => horasEntre(r.entrada, r.fechaCompra))),
  };
  const durTxt = (h: number | null) => (h == null || !Number.isFinite(h) ? "—" : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} días`);
  const ORIGEN_NOMBRE = Object.fromEntries(ORIGENES) as Record<string, string>;

  // ----- Motivos: por qué compran, por qué no y qué llamadas no cualificaban -----
  const llamadasConResultado = llamadas.filter((l) => l.pasada && (l.vendido === "si" || l.vendido === "no" || l.asistio === "no"));
  const conteoMotivos = (lista: typeof llamadasConResultado) => {
    const m = new Map<string, number>(); lista.forEach((l) => { const k = resultados[l.id]?.motivo || "Sin motivo"; m.set(k, (m.get(k) || 0) + 1); });
    return Array.from(m.entries()).sort((a, b) => (a[0] === "Sin motivo" ? 1 : b[0] === "Sin motivo" ? -1 : b[1] - a[1]));
  };
  const motNoCompra = conteoMotivos(llamadasConResultado.filter((l) => l.vendido === "no"));
  const motCompra = conteoMotivos(llamadasConResultado.filter((l) => l.vendido === "si"));
  const motNoVino = conteoMotivos(llamadasConResultado.filter((l) => l.asistio === "no"));
  const noCualifican = llamadasConResultado.filter((l) => String(resultados[l.id]?.motivo || "").startsWith("No cualifica"));
  const vinieronMarcadas = llamadasConResultado.filter((l) => l.vendido === "si" || l.vendido === "no");
  const recDe = (contacto: string) => datos.recorridos?.[contacto];
  const origenDe = (contacto: string) => { const r = recDe(contacto); return r ? (Object.fromEntries(ORIGENES) as Record<string, string>)[r.origen] || r.origen : "Sin conversación por Instagram"; };
  const cualificaPor = (clave: (l: (typeof vinieronMarcadas)[number]) => string) => Array.from(vinieronMarcadas.reduce((m, l) => {
    const k = clave(l); const x = m.get(k) || { k, llamadas: 0, noCualifica: 0, compran: 0 };
    x.llamadas++; if (String(resultados[l.id]?.motivo || "").startsWith("No cualifica")) x.noCualifica++; if (l.vendido === "si") x.compran++;
    m.set(k, x); return m;
  }, new Map<string, { k: string; llamadas: number; noCualifica: number; compran: number }>()).values()).sort((a, b) => b.llamadas - a.llamadas);
  const cualPorOrigen = cualificaPor((l) => origenDe(l.contacto));
  const cualPorSetter = cualificaPor((l) => (l.setter === "sí" ? "La agendó el setter" : "Reservó por su cuenta"));

  const bloqueEmbudo = (
    <div className="pn-embudo">
      {[{ nombre: "Entran", n: e.entran }, ...pasos.map((p) => ({ nombre: p.nombre, n: p.a }))].map((s, k) => {
        const p = k > 0 ? pasos[k - 1] : null;
        const ancho = Math.max(6, (100 * s.n) / Math.max(1, e.entran));
        return (
          <div key={s.nombre} className="pn-et">
            {p && (
              <div className={`pn-et-conv tono-${p.tono}${cuello?.id === p.id ? " is-cuello" : ""}`}>
                <span>↓ {pct(p.tasa)}</span><small>objetivo {p.obj}%</small>{cuello?.id === p.id && <em>cuello de botella</em>}
              </div>
            )}
            <div className="pn-et-fila">
              <span className="pn-et-nombre">{s.nombre}</span>
              <div className="pn-et-barra"><div style={{ width: `${Math.min(100, ancho)}%` }}><b>{int(s.n)}</b></div></div>
            </div>
          </div>
        );
      })}
      {e.facturacion > 0 && <p className="pn-sub">Facturación de estas personas: <b>{eur(e.facturacion)}</b></p>}
    </div>
  );

  return (
    <div className="pn-app">
      <aside className="pn-side">
        <div className="pn-marca"><span className="pn-logo">FCD</span><div><b>Fit con Damián</b><small>Panel interno</small></div></div>
        <nav className="pn-nav" aria-label="Secciones">
          {visibles.map(([k, n]) => (
            <button key={k} type="button" aria-current={pestana === k ? "page" : undefined} onClick={() => irA(k)}><span className="pn-nav-et"><Icono k={k} />{n}</span>{k === "ventas" && pendientes > 0 && <span className="pn-badge">{pendientes}</span>}{k === "tareas" && tareasAbiertas > 0 && <span className="pn-badge">{tareasAbiertas}</span>}</button>
          ))}
        </nav>
        <div className="pn-side-pie">
          {esAdmin ? <>
            <span>{datos.meta.dms ? `DMs de Instagram ${hace(datos.meta.dms)}` : "DMs de Instagram: pendiente"}</span>
            <span>Datos {hace(datos.meta.perfil)}</span>
          </> : <span>Has entrado como <b>{usuario.nombre}</b></span>}
          <button type="button" className="pn-link" onClick={salir}>Salir</button>
        </div>
      </aside>

      <main className="pn-main">
        <header className="pn-top">
          <div>
            <span className="pn-fecha">{fmtLargo.format(new Date()).replace(/^./, (c) => c.toUpperCase())} · <Icono k={pestana} /> {PESTANAS.find(([k]) => k === pestana)?.[1]}</span>
            <h1>{PESTANAS.find(([k]) => k === pestana)?.[1]}</h1>
            {!sinPeriodo && <p className="pn-sub">{nombrePeriodo.charAt(0).toUpperCase() + nombrePeriodo.slice(1)} · embudo actualizado {hace(datos.meta.embudo)}</p>}
          </div>
          <div className="pn-top-acc">
            {!sinPeriodo && <>
            <div className="pn-chips" role="group" aria-label="Periodo">
              {PERIODOS.map((p) => <button key={p} type="button" aria-pressed={periodo === p} onClick={() => setPeriodo(p)}>{p === "mes" ? "Este mes" : `${p} d`}</button>)}
            </div>
            <div className="pn-semana" role="group" aria-label="Semana concreta">
              {esSemana && <button type="button" className="pn-link" aria-label="Semana anterior" onClick={() => setPeriodo(`sem:${sumarDias(desde, -7)}`)}>‹</button>}
              <select aria-label="Elegir una semana" value={esSemana ? String(periodo) : ""} onChange={(ev) => ev.target.value && setPeriodo(ev.target.value)}>
                <option value="">Elegir semana…</option>
                {semanasElegibles.map((l) => <option key={l} value={`sem:${l}`}>{l === lunesHoy ? "Esta semana" : l === sumarDias(lunesHoy, -7) ? "Semana pasada" : `Semana del ${dia(l)} al ${dia(sumarDias(l, 6))}`}</option>)}
              </select>
              {esSemana && desde < lunesHoy && <button type="button" className="pn-link" aria-label="Semana siguiente" onClick={() => setPeriodo(`sem:${sumarDias(desde, 7)}`)}>›</button>}
            </div>
            <button type="button" className="pn-btn" disabled={!!actualizando} onClick={() => actualizar(true)}>{actualizando ? "Actualizando…" : "↻ Actualizar"}</button>
            </>}
            <span className="pn-avatar" aria-hidden="true">{esAdmin ? "D" : (usuario.nombre || "?").charAt(0).toUpperCase()}</span>
          </div>
        </header>

        {msgAct && <p className="pn-aviso" role="status">{msgAct}</p>}
        {conexiones.ultimoError && <p className="pn-aviso">La última actualización automática falló: {conexiones.ultimoError}</p>}
        {!almacen && <p className="pn-aviso">Falta conectar el almacenamiento del panel en Vercel.</p>}

        {pestana === "resumen" && (
          <>
            <div className="pn-kpis">
              <Kpi destacado etiqueta="Gente que entra" valor={int(e.entran)} pie={`${int(aperturas.n ? Math.round(e.entran / aperturas.n) : null)} al día`} spark={sparkEntran} />
              <Kpi destacado etiqueta="Tasa de contestación" valor={pct(tasaContestacion)} tono={tonoObjetivo(tasaContestacion, OBJETIVOS.responden)} pie={`${int(aperturasResp)} de ${int(aperturasEnviadas)} primeros mensajes`} spark={sparkResp} />
              <Kpi destacado etiqueta="Llegan al final" valor={pct(ratio(e.final, e.conversan))} tono={tonoObjetivo(ratio(e.final, e.conversan), OBJETIVOS.final)} pie={`${int(e.final)} de ${int(e.conversan)} que conversan`} />
              <Kpi destacado etiqueta="Nos dan sus datos" valor={pct(ratio(e.datos, e.conversan))} pie={`${int(e.datos)} · ${pct(ratio(e.datos, e.final))} de las que llegan al final`} />
              <Kpi etiqueta="Agendas" valor={int(ventas.reservadas)} pie={`${int(ventas.canceladas)} canceladas`} spark={sparkAgendas} />
              <Kpi etiqueta="Show rate" valor={pct(ventas.show)} tono={tonoObjetivo(ventas.show, OBJETIVOS.vienen)} pie={`${int(ventas.vinieron)} vinieron · ${int(ventas.noVinieron)} no`} />
              <Kpi etiqueta="Tasa de cierre" valor={pct(ventas.cierre)} tono={tonoObjetivo(ventas.cierre, OBJETIVOS.compran)} pie={`${int(ventas.cerradas)} cerradas · ${int(ventas.noCerradas)} no`} />
              <Kpi etiqueta="Facturación" valor={eur(facturacionMostrada)} pie={`${hayVentasAuto ? `${int(ventasPeriodo.nVentas)} ventas nuevas · ` : ""}ticket medio ${eur(ticketMostrado)}`} />
              {cashMostrado != null && <Kpi etiqueta="Cash collect" valor={eur(cashMostrado)} pie={`cobrado en el periodo · ${eur(ventasPeriodo.pendiente)} pendiente de cobro`} spark={sparkVentas} />}
              {cashMostrado != null && <Kpi etiqueta="Beneficio (caja)" valor={eur(cashMostrado - gastoTotal)} tono={cashMostrado - gastoTotal >= 0 ? "ok" : "bad"} pie={`cash ${eur(cashMostrado)} − gastos ${eur(gastoTotal)}`} />}
              <Kpi etiqueta="Coste por agenda" valor={eur(coste(costeCaptacion, ventas.reservadas))} pie={`captación ${eur(costeCaptacion)} · venta ${eur(coste(costeCaptacion, hayVentasAuto ? ventasPeriodo.nVentas : ventas.cerradas))}`} />
            </div>
            <div className="pn-dos">
              {bloqueCuello}
              <Seccion titulo="Embudo" sub="De cada 100 personas que entran, cuántas avanzan.">{bloqueEmbudo}</Seccion>
            </div>
            <Seccion titulo="Gente que entra cada día" sub="Por dónde llega cada persona el día en que empieza a hablar con nosotros.">
              <Barras
                filas={diasEmbudo.map((d) => ({ x: d.fecha, ...Object.fromEntries(ORIGENES.map(([o]) => [o, num(d[`${o}_entran`])])), conv: ORIGENES.reduce((t, [o]) => t + num(d[`${o}_conversan`]), 0) }))}
                series={ORIGENES.map(([o, n]) => ({ clave: o, nombre: n, color: COLOR_ORIGEN[o] }))}
                etiqueta={dia} extra={(f) => `Conversan: ${int(num(f.conv))}`} vacio="Todavía no hay días calculados en este periodo."
              />
            </Seccion>
            {pendientes > 0 && (
              <button type="button" className="pn-aviso pn-aviso-btn" onClick={() => irA("ventas")}>Tienes {ventas.sinMarcar} llamadas sin marcar si vinieron y {ventas.ventaSinMarcar} sin marcar si compraron → marcar ahora</button>
            )}
          </>
        )}

        {pestana === "embudo" && (
          <>
            <div className="pn-chips" role="group" aria-label="Por dónde entran">
              <button type="button" aria-pressed={origen === "todas"} onClick={() => setOrigen("todas")}>Todas</button>
              {ORIGENES.map(([o, n]) => <button key={o} type="button" aria-pressed={origen === o} onClick={() => setOrigen(o)}>{n}</button>)}
            </div>
            <div className="pn-fun-layout">
              <Seccion titulo="Embudo" sub="Pincha en una capa o en lo que se pierde entre dos capas para ver exactamente dónde se queda la gente.">
                {vistaEmbudo}
              </Seccion>
              <div className="pn-fun-det" aria-live="polite">{detalleEmbudo}</div>
            </div>
            <Seccion titulo="Comparativa por origen" sub="Qué tipo de entrada convierte mejor en cada paso.">
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Origen</th><th className="r">Entran</th><th className="r">Responden</th><th className="r">Llegan al final</th><th className="r">Dan datos</th><th className="r">Agendan</th><th className="r">Entran → agendan</th></tr></thead>
                  <tbody>
                    {porOrigen.map((r) => (
                      <tr key={r.o}>
                        <td><i className="pn-cuadro" style={{ background: COLOR_ORIGEN[r.o] }} />{r.n}</td>
                        <td className="r">{int(r.entran)}</td>
                        <td className="r"><span className={`pn-pill tono-${tonoObjetivo(ratio(r.conversan, r.entran), OBJETIVOS.responden)}`}>{pct(ratio(r.conversan, r.entran))}</span></td>
                        <td className="r"><span className={`pn-pill tono-${tonoObjetivo(ratio(r.final, r.conversan), OBJETIVOS.final)}`}>{pct(ratio(r.final, r.conversan))}</span></td>
                        <td className="r">{pct(ratio(r.datos, r.final))}</td>
                        <td className="r">{int(r.agendan)}</td>
                        <td className="r"><b>{pct(ratio(r.agendan, r.entran))}</b></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Seccion>
            <details className="pn-details">
              <summary>Cómo se calcula y objetivos</summary>
              <dl>
                <dt>Entran</dt><dd>Personas cuya primera conversación de Instagram empezó en el periodo.</dd>
                <dt>Responden</dt><dd>Nos escriben por privado después de nuestro primer mensaje. Las que nos escriben ellas cuentan siempre.</dd>
                <dt>Llegan al final</dt><dd>El setter ya les pidió el correo o el teléfono para la llamada.</dd>
                <dt>Nos dan sus datos</dt><dd>Dejaron su correo en la conversación.</dd>
                <dt>Agendan, vienen, compran</dt><dd>Llamada reservada en GoHighLevel sin cancelar; las que vinieron y las que compraron según lo marcado.</dd>
                <dt>Objetivos</dt><dd>Responden {OBJETIVOS.responden}% · final {OBJETIVOS.final}% · datos {OBJETIVOS.datos}% · agendan {OBJETIVOS.agendan}% · vienen {OBJETIVOS.vienen}% · compran {OBJETIVOS.compran}%. Verde si se cumple, ámbar si está cerca, rojo si está lejos. Dime si quieres otros.</dd>
              </dl>
            </details>
          </>
        )}

        {pestana === "captacion" && (
          <>
            <div className="pn-kpis">
              <Kpi destacado etiqueta="Bienvenidas enviadas" valor={int(aperturas.tot.b_env)} pie={`${int(aperturas.n ? Math.round(aperturas.tot.b_env / aperturas.n) : null)} al día`} spark={porDia((d) => embPorFecha.get(d)?.b_env || 0)} />
              <Kpi destacado etiqueta="Responden a la bienvenida" valor={pct(ratio(aperturas.tot.b_resp, aperturas.tot.b_env))} tono={tonoObjetivo(ratio(aperturas.tot.b_resp, aperturas.tot.b_env), OBJETIVOS.responden)} pie={`${int(aperturas.tot.b_resp)} de ${int(aperturas.tot.b_env)}`} />
              <Kpi destacado etiqueta="Mensajes a seguidoras" valor={int(aperturas.tot.s_env)} pie={`${int(aperturas.n ? Math.round(aperturas.tot.s_env / aperturas.n) : null)} al día`} spark={porDia((d) => embPorFecha.get(d)?.s_env || 0)} />
              <Kpi destacado etiqueta="Responden al mensaje" valor={pct(ratio(aperturas.tot.s_resp, aperturas.tot.s_env))} tono={tonoObjetivo(ratio(aperturas.tot.s_resp, aperturas.tot.s_env), OBJETIVOS.responden)} pie={`${int(aperturas.tot.s_resp)} de ${int(aperturas.tot.s_env)}`} />
              <Kpi etiqueta="Mensajes manuales del setter" valor={int(aperturas.tot.manual)} pie="aperturas y seguimientos" spark={porDia((d) => embPorFecha.get(d)?.manual || 0)} />
              <Kpi etiqueta="Seguidores" valor={int(datos.perfil?.seguidores)} pie={seguidoresNeto == null ? "crecimiento neto: en unos días" : `${seguidoresNeto >= 0 ? "+" : ""}${int(seguidoresNeto)} ${nombrePeriodo}`} />
            </div>
            <Seccion titulo="De dónde entra cada conversación, día a día" sub="Personas que empiezan a hablar con nosotros cada día, según cómo llegan. Entre paréntesis, cuántas de ellas conversan (responden por privado).">
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Día</th>{ORIGENES.map(([o, n]) => <th key={o} className="r"><i className="pn-cuadro" style={{ background: COLOR_ORIGEN[o] }} />{n}</th>)}<th className="r">Total</th></tr></thead>
                  <tbody>
                    {diasEmbudo.length ? diasEmbudo.slice().reverse().map((d) => (
                      <tr key={d.fecha}>
                        <td>{dia(d.fecha)}{d.fecha === hoy && <span className="pn-vivo">hoy</span>}</td>
                        {ORIGENES.map(([o]) => <td key={o} className="r">{num(d[`${o}_entran`]) ? <>{int(num(d[`${o}_entran`]))} <span className="pn-sub">({int(num(d[`${o}_conversan`]))})</span></> : "—"}</td>)}
                        <td className="r"><b>{int(ORIGENES.reduce((t, [o]) => t + num(d[`${o}_entran`]), 0))}</b> <span className="pn-sub">({int(ORIGENES.reduce((t, [o]) => t + num(d[`${o}_conversan`]), 0))})</span></td>
                      </tr>
                    )) : <tr><td colSpan={ORIGENES.length + 2} className="pn-vacio">Todavía no hay días calculados.</td></tr>}
                    {diasEmbudo.length > 0 && (
                      <tr className="pn-total">
                        <td>Total</td>
                        {ORIGENES.map(([o]) => { const en = diasEmbudo.reduce((t, d) => t + num(d[`${o}_entran`]), 0), cv = diasEmbudo.reduce((t, d) => t + num(d[`${o}_conversan`]), 0); return <td key={o} className="r">{int(en)} <span className="pn-sub">({int(cv)} · {pct(ratio(cv, en))})</span></td>; })}
                        <td className="r">{int(e.entran)} <span className="pn-sub">({int(e.conversan)})</span></td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <p className="pn-sub">Lead magnet: comentan una palabra clave (o una o dos palabras) en un reel y les escribimos por privado. Palabra clave: nos escriben por privado QUIERO, INFO u otra palabra clave de vuestros anuncios o publicaciones. Historia: el setter les escribe porque reaccionaron a una historia.</p>
            </Seccion>
            {(() => { const sinPlantilla = aperturas.filas.reduce((t, f) => t + f.nuevo, 0); return sinPlantilla >= 10 ? (
              <div className="pn-aviso">⚠️ Hay {int(sinPlantilla)} primeros mensajes en este periodo con un texto que el panel no reconoce (¿plantilla nueva del setter?). No se cuentan como bienvenidas ni como mensajes a seguidoras hasta que se añada la plantilla.</div>
            ) : null; })()}
            <Seccion titulo="Primeros mensajes enviados y respondidos cada día">
              <Barras
                filas={aperturas.filas.map((f) => ({ x: f.fecha, b: f.b_env, s: f.s_env, o: f.o_env, r: f.b_resp + f.s_resp + f.o_resp }))}
                series={[{ clave: "b", nombre: "Bienvenidas", color: "#343337" }, { clave: "s", nombre: "Mensajes a seguidoras", color: "#b58fd6" }, { clave: "o", nombre: "Otros", color: "#d9a441" }]}
                etiqueta={dia} extra={(f) => `Respondieron: ${int(num(f.r))}`} vacio="Todavía no hay días calculados."
              />
            </Seccion>
            <Seccion titulo="Detalle por día" sub='Bienvenidas: "me has pillado (justo) con el móvil…". Seguidoras: "te llevo viendo un tiempo…", "llevo un tiempo viéndote…", "te quería hacer una preguntita rápida…" y "he visto que te ha gustado mi publicación…". Otros: consejo, vídeo de turnos e historias.'>
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Día</th><th className="r">Bienvenidas</th><th className="r">Responden</th><th className="r">%</th><th className="r">A seguidoras</th><th className="r">Responden</th><th className="r">%</th><th className="r">Otros</th><th className="r">Manuales totales</th></tr></thead>
                  <tbody>
                    {aperturas.filas.length ? aperturas.filas.slice().reverse().map((f) => (
                      <tr key={f.fecha}>
                        <td>{dia(f.fecha)}{f.fecha === hoy && <span className="pn-vivo">hoy</span>}</td>
                        <td className="r">{int(f.b_env)}</td><td className="r">{int(f.b_resp)}</td><td className="r"><span className={`pn-pill tono-${tonoObjetivo(ratio(f.b_resp, f.b_env), OBJETIVOS.responden)}`}>{pct(ratio(f.b_resp, f.b_env))}</span></td>
                        <td className="r">{int(f.s_env)}</td><td className="r">{int(f.s_resp)}</td><td className="r"><span className={`pn-pill tono-${tonoObjetivo(ratio(f.s_resp, f.s_env), OBJETIVOS.responden)}`}>{pct(ratio(f.s_resp, f.s_env))}</span></td>
                        <td className="r">{int(f.o_env)}</td><td className="r">{int(f.manual)}</td>
                      </tr>
                    )) : <tr><td colSpan={9} className="pn-vacio">Todavía no hay días calculados.</td></tr>}
                    {aperturas.filas.length > 0 && (
                      <tr className="pn-total">
                        <td>Total</td>
                        <td className="r">{int(aperturas.tot.b_env)}</td><td className="r">{int(aperturas.tot.b_resp)}</td><td className="r">{pct(ratio(aperturas.tot.b_resp, aperturas.tot.b_env))}</td>
                        <td className="r">{int(aperturas.tot.s_env)}</td><td className="r">{int(aperturas.tot.s_resp)}</td><td className="r">{pct(ratio(aperturas.tot.s_resp, aperturas.tot.s_env))}</td>
                        <td className="r">{int(aperturas.tot.o_env)}</td><td className="r">{int(aperturas.tot.manual)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </Seccion>
            <Seccion titulo="Qué plantilla funciona mejor" sub={`Cada fila es un primer mensaje que enviamos (con el nombre quitado), en las conversaciones que empezamos nosotros ${nombrePeriodo}. Los % son sobre los enviados. «Agendan» y «Compran» solo cuentan si su correo, teléfono o Instagram coincide con la llamada o la venta, así que se quedan cortos. Lo enviado en los últimos días aún no ha tenido tiempo de llegar a llamada.`}>
              {comparaPlantillas.length ? (() => {
                const pc = (a: number, b: number) => (b ? `${(Math.round((1000 * a) / b) / 10).toLocaleString("es-ES")}%` : "—");
                const fiables = comparaPlantillas.filter((p) => p.id !== "sueltos" && p.e >= 50);
                const mejor = (k: "r" | "o" | "a") => (fiables.length > 1 ? fiables.reduce((m, p) => (p[k] / p.e > m[k] / m.e ? p : m)).id : "");
                const mejores = { r: mejor("r"), o: mejor("o"), a: mejor("a") };
                const TIPO: Record<string, string> = { b: "Bienvenida", s: "A seguidora", h: "Historia", o: "Otros", otra: "Otra" };
                const celda = (p: (typeof comparaPlantillas)[number], k: "r" | "o" | "x" | "a" | "v") => (
                  <td className="r">{int(p[k])} <span className={(k === "r" || k === "o" || k === "a") && mejores[k] === p.id ? "pn-pill tono-ok" : "pn-sub"}>{pc(p[k], p.e)}</span></td>
                );
                return (
                  <>
                  <div className="pn-plant-tarjetas">
                    {comparaPlantillas.map((p) => (
                      <article key={p.id} className={`pn-plant-tarjeta${p.id === "sueltos" ? " pn-plant-sueltos" : ""}`}>
                        <div><span className="pn-pill tono-neutro">{TIPO[p.tipo] || p.tipo}</span> <small className="pn-sub">{p.primero === p.ultimo ? dia(p.primero) : `${dia(p.primero)} – ${dia(p.ultimo)}`}</small></div>
                        <p>{p.texto}</p>
                        <dl>
                          <div><dt>Enviados</dt><dd>{int(p.e)}</dd></div>
                          {([["r", "Responden"], ["o", "Oferta"], ["x", "Datos"], ["a", "Agendan"], ["v", "Compran"]] as const).map(([k, t]) => (
                            <div key={k}><dt>{t}</dt><dd>{int(p[k])} <span className={(k === "r" || k === "o" || k === "a") && mejores[k] === p.id ? "pn-pill tono-ok" : "pn-sub"}>{pc(p[k], p.e)}</span></dd></div>
                          ))}
                        </dl>
                      </article>
                    ))}
                  </div>
                  <div className="pn-tablewrap pn-plant-wrap">
                    <table className="pn-table pn-plant">
                      <thead><tr><th>Primer mensaje</th><th className="r">Enviados</th><th className="r">Responden</th><th className="r">Oferta de llamada</th><th className="r">Dan datos</th><th className="r">Agendan</th><th className="r">Compran</th></tr></thead>
                      <tbody>
                        {comparaPlantillas.map((p) => (
                          <tr key={p.id} className={p.id === "sueltos" ? "pn-plant-sueltos" : undefined}>
                            <td className="pn-plant-texto">
                              <span className="pn-pill tono-neutro">{TIPO[p.tipo] || p.tipo}</span> <small className="pn-sub">{p.primero === p.ultimo ? dia(p.primero) : `${dia(p.primero)} – ${dia(p.ultimo)}`}</small>
                              <div>{p.texto}</div>
                            </td>
                            <td className="r">{int(p.e)}</td>
                            {celda(p, "r")}{celda(p, "o")}{celda(p, "x")}{celda(p, "a")}{celda(p, "v")}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  </>
                );
              })() : <p className="pn-vacio">{datos.plantillas ? "No se envió ningún primer mensaje en este periodo." : "Se calcula en la próxima actualización (cada hora)."}</p>}
              <p className="pn-sub">En verde, la mejor de cada paso entre las plantillas con al menos 50 envíos en el periodo. Para comparar bien, mira plantillas de fechas parecidas: en diciembre responde menos gente por la época.</p>
            </Seccion>
          </>
        )}

        {pestana === "tareas" && (() => {
          const lista = tareas.filter((t) => filtroTarea === "Todas" || t.tipo === filtroTarea);
          const grupos: [string, Tarea[]][] = [
            ["Vencidas", lista.filter((t) => !hechas[t.id] && t.vence < hoy)],
            ["Hoy", lista.filter((t) => !hechas[t.id] && t.vence === hoy)],
            ["Próximas", lista.filter((t) => !hechas[t.id] && t.vence > hoy).sort((a, b) => (a.vence < b.vence ? -1 : 1))],
            ["Hechas", lista.filter((t) => hechas[t.id])],
          ];
          const n = (g: string) => grupos.find((x) => x[0] === g)?.[1].length || 0;
          return (
            <>
              <div className="pn-kpis pn-kpis-4">
                <Kpi destacado etiqueta="Vencidas" valor={int(n("Vencidas"))} pie="ya deberían estar hechas" />
                <Kpi etiqueta="Para hoy" valor={int(n("Hoy"))} pie={fmtLargo.format(new Date())} />
                <Kpi etiqueta="Próximas" valor={int(n("Próximas"))} pie="próximos 7 días" />
                <Kpi etiqueta="Hechas" valor={int(n("Hechas"))} pie="marcadas como hechas" />
              </div>
              <div className="pn-chips" role="group" aria-label="Tipo de tarea">
                {(["Todas", "Llamadas", "Mensajes", "Ventas"] as const).map((t) => <button key={t} type="button" aria-pressed={filtroTarea === t} onClick={() => setFiltroTarea(t)}>{t} <span className="pn-chip-n">{t === "Todas" ? tareas.filter((x) => !hechas[x.id]).length : tareas.filter((x) => x.tipo === t && !hechas[x.id]).length}</span></button>)}
              </div>
              {error && <p className="pn-err" role="alert">{error}</p>}
              <div className="pn-tareas">
                {grupos.map(([g, l]) => (
                  <section key={g} className={`pn-panel pn-tgrupo${g === "Vencidas" && l.length ? " is-venc" : ""}`}>
                    <div className="pn-panel-head"><h2>{g} <span className="pn-chip-n">{l.length}</span></h2></div>
                    {l.length ? (
                      <ul className="pn-tlista">
                        {l.slice(0, g === "Hechas" ? 15 : 60).map((t) => (
                          <li key={t.id} className={hechas[t.id] ? "is-hecha" : ""}>
                            <button type="button" className="pn-tcheck" aria-pressed={Boolean(hechas[t.id])} aria-label={hechas[t.id] ? "Marcar como pendiente" : "Marcar como hecha"} onClick={() => marcarTarea(t.id, !hechas[t.id])}>{hechas[t.id] ? "✓" : ""}</button>
                            <div className="pn-tcuerpo">
                              <b>{t.titulo}</b>
                              {t.detalle && <span className="pn-tdet">{t.detalle}</span>}
                              {t.agenda && !hechas[t.id] && (
                                <span className="pn-tmarcar">
                                  ¿Vino? <SiNo valor={t.agenda.asistio} etiqueta="¿Vino?" onCambio={(v) => marcar(t.agenda!.id, { asistio: v })} />
                                  ¿Compró? <SiNo valor={t.agenda.vendido} etiqueta="¿Compró?" desactivado={t.agenda.asistio !== "si"} onCambio={(v) => marcar(t.agenda!.id, { asistio: "si", vendido: v })} />
                                </span>
                              )}
                            </div>
                            <span className="pn-ttags"><span className={`pn-pill ${t.prioridad === "Alta" ? "tono-bad" : t.prioridad === "Media" ? "tono-warn" : "tono-neutro"}`}>{t.prioridad}</span><span className="pn-pill tono-neutro">{g === "Hoy" ? "Hoy" : dia(t.vence)}</span></span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="pn-vacio">Nada por aquí 🎉</p>}
                  </section>
                ))}
              </div>
              <p className="pn-sub">Las tareas salen solas de tus datos: llamadas de la agenda, conversaciones de Instagram que se quedaron sin respuesta, personas que dieron sus datos y no agendaron, y cobros pendientes. Se actualizan cada hora.</p>
            </>
          );
        })()}

        {pestana === "recorrido" && (
          <Seccion titulo="De seguidora a clienta, persona a persona" sub={`Personas que empezaron a hablar con vosotros ${nombrePeriodo}: por dónde entraron, cuándo respondieron, si llegaron a la llamada y si compraron. Pincha en una persona para ver su línea de tiempo.`}>
            <div className="pn-rec-embudo">
              {ETAPAS.map((n, i) => (
                <button key={n} type="button" className={`pn-rec-paso${recFiltro === i ? " is-sel" : ""}`} onClick={() => setRecFiltro(i)}>
                  <b>{int(recCuenta[i])}</b><span>{n}</span>{i > 0 && <small>{pct(ratio(recCuenta[i], recCuenta[i - 1]))} del paso anterior</small>}
                </button>
              ))}
            </div>
            <div className="pn-kpis pn-kpis-4">
              <Kpi etiqueta="Tardan en responder" valor={durTxt(recTiempos.responde)} pie="desde el primer mensaje (mediana)" />
              <Kpi etiqueta="De responder a agendar" valor={durTxt(recTiempos.agenda)} pie="mediana de las que agendan" />
              <Kpi etiqueta="De agendar a la llamada" valor={durTxt(recTiempos.llamada)} pie="entre la reserva y la llamada" />
              <Kpi etiqueta="De entrar a comprar" valor={durTxt(recTiempos.compra)} pie="ciclo completo de las que compran" />
            </div>
            <h3 className="pn-h3">Qué contenido trae clientas que compran</h3>
            <p className="pn-sub">El tema sale del reel que comentaron o de lo que ellas dicen en sus primeros mensajes («vi tu vídeo de los turnos…»). El gasto es el de los anuncios del mismo tema en el periodo (según el nombre y el texto del anuncio).</p>
            <div className="pn-tablewrap">
              <table className="pn-table">
                <thead><tr><th>Contenido</th><th className="r">Entraron</th><th className="r">Dicen el vídeo</th><th className="r">Responden</th><th className="r">Llamada</th><th className="r">Vienen</th><th className="r">Compran</th><th className="r">Facturado</th><th className="r">Gasto anuncios</th><th className="r">Retorno</th><th>Qué hacer</th></tr></thead>
                <tbody>
                  {porTema.map((x) => { const [c, tono] = consejoTema(x); return (
                    <tr key={x.tema}>
                      <td className="pn-td-larga"><b>{x.tema}</b>{x.campanas.length > 0 && <small>{x.campanas.slice(0, 3).join(" · ")}</small>}</td>
                      <td className="r">{int(x.entraron)}</td><td className="r">{int(x.dicenVideo)}</td><td className="r">{int(x.respondieron)}</td><td className="r">{int(x.agendaron)}</td><td className="r">{int(x.vinieron)}</td>
                      <td className="r"><b>{int(x.compraron)}</b></td><td className="r">{eur(x.facturado)}</td><td className="r">{x.gasto ? eur(x.gasto) : "—"}</td>
                      <td className="r">{x.gasto ? `${(x.facturado / x.gasto).toLocaleString("es-ES", { maximumFractionDigits: 1 })}x` : "—"}</td>
                      <td><span className={`pn-pill tono-${tono}`}>{c}</span></td>
                    </tr>
                  ); })}
                  {!porTema.length && <tr><td colSpan={11} className="pn-vacio">Sin datos todavía.</td></tr>}
                </tbody>
              </table>
            </div>
            <div className="pn-rec-filtros">
              <input type="search" placeholder="Buscar por usuario o nombre" value={recBusca} onChange={(ev) => setRecBusca(ev.target.value)} aria-label="Buscar persona" />
              <select value={recOrigen} onChange={(ev) => setRecOrigen(ev.target.value as "todas" | Origen)} aria-label="Por dónde entró">
                <option value="todas">Todas las entradas</option>
                {ORIGENES.map(([o, n]) => <option key={o} value={o}>{n}</option>)}
              </select>
              <span className="pn-sub">{int(recFiltrados.length)} personas{recFiltro > 0 ? ` · han llegado al menos a «${ETAPAS[recFiltro]}»` : ""}</span>
            </div>
            <div className="pn-tablewrap">
              <table className="pn-table pn-rec-tabla">
                <thead><tr><th>Persona</th><th>Entró por</th><th>Contenido</th>{ETAPAS.map((n) => <th key={n} className="c">{n}</th>)}<th className="r">Importe</th></tr></thead>
                <tbody>
                  {recFiltrados.slice(0, recMas).map((r) => {
                    const fechas = [r.entrada, r.respondio || "", r.final ? "✓" : "", r.datos ? "✓" : "", r.ag && !r.cancelada ? r.ag.reservada : "", r.l?.asistio === "si" ? r.ag?.fecha || "✓" : r.l?.asistio === "no" ? "no" : "", r.venta ? r.fechaCompra || "✓" : r.l?.vendido === "no" ? "no" : ""];
                    return (
                      <Fragment key={r.id}>
                        <tr className={`pn-rec-fila${recAbierto === r.id ? " is-open" : ""}`} onClick={() => setRecAbierto(recAbierto === r.id ? "" : r.id)}>
                          <td>{r.u ? <b>@{r.u}</b> : <span className="pn-sub">sin usuario</span>}{r.nombre && <small className="pn-rec-nombre">{r.nombre}</small>}</td>
                          <td><span className="pn-rec-origen" style={{ background: COLOR_ORIGEN[r.origen as Origen] || "#999" }} />{ORIGEN_NOMBRE[r.origen] || r.origen}</td>
                          <td>{temaRec(r) !== "Sin identificar" ? <span className="pn-pill tono-neutro" title={r.temaFuente || ""}>{temaRec(r)}</span> : <span className="pn-rec-no">·</span>}</td>
                          {fechas.map((f, i) => <td key={i} className="c">{!f ? <span className="pn-rec-no">·</span> : f === "no" ? <span className="pn-rec-x">✕</span> : f === "✓" ? <span className="pn-rec-si">✓</span> : <span className="pn-rec-si" title={fechaHora(f)}>{dia(f)}</span>}</td>)}
                          <td className="r">{r.venta ? <b>{eur(r.importe)}</b> : "—"}</td>
                        </tr>
                        {recAbierto === r.id && (
                          <tr className="pn-rec-det"><td colSpan={ETAPAS.length + 4}>
                            <ol className="pn-rec-linea">
                              <li className="is-si"><b>Entró</b> por {ORIGEN_NOMBRE[r.origen] || r.origen} · {fechaHora(r.entrada)}{r.post && <> · <a href={`https://www.instagram.com/p/${r.post}/`} target="_blank" rel="noopener noreferrer">ver la publicación</a></>}
                                {temaRec(r) !== "Sin identificar" && <span className="pn-rec-tema">Contenido que la trajo: <b>{temaRec(r)}</b>{r.temaFuente ? ` (${r.temaFuente})` : ""}{(anunciosPorTema.get(temaRec(r))?.size || 0) > 0 && <> · anuncios activos de este tema: {Array.from(anunciosPorTema.get(temaRec(r)) || []).slice(0, 3).join(", ")}</>}</span>}
                              </li>
                              {(r.dice || r.dolor || r.objetivo || r.resumen) && (
                                <li className="is-info"><b>Lo que nos contó</b>
                                  {r.dice && <q className="pn-rec-cita">{r.dice}</q>}
                                  {(r.dolor || r.objetivo) && <span className="pn-rec-ninjo">{r.dolor && <>Problema: {r.dolor}. </>}{r.objetivo && <>Objetivo: {r.objetivo}.</>}</span>}
                                  {r.resumen && <span className="pn-rec-ninjo">Resumen (de cuando estaba Ninjo): {r.resumen}</span>}
                                </li>
                              )}
                              <li className={r.respondio ? "is-si" : ""}><b>{r.respondio ? "Respondió" : "No ha respondido"}</b>{r.respondio && <> · {fechaHora(r.respondio)} ({durTxt(horasEntre(r.entrada, r.respondio))} después)</>}</li>
                              <li className={r.final ? "is-si" : ""}><b>{r.final ? "Llegó al final de la conversación" : "No llegó al final"}</b>{r.datos && " · dio sus datos"}</li>
                              {r.ag ? <li className={r.cancelada ? "is-no" : "is-si"}><b>{r.cancelada ? "Agendó y canceló" : "Agendó llamada"}</b> · reservó el {fechaHora(r.ag.reservada)} para el {fechaHora(r.ag.fecha)}{r.ag.setter === "sí" ? " · la agendó el setter" : ""}</li> : <li><b>No ha agendado</b></li>}
                              {r.ag && !r.cancelada && <li className={r.l?.asistio === "si" ? "is-si" : r.l?.asistio === "no" ? "is-no" : ""}><b>{r.l?.asistio === "si" ? "Vino a la llamada" : r.l?.asistio === "no" ? "No vino" : r.l?.pasada ? "Llamada sin marcar" : "Llamada pendiente"}</b></li>}
                              {r.ag && r.l?.asistio === "si" && <li className={r.venta ? "is-si" : r.l?.vendido === "no" ? "is-no" : ""}><b>{r.venta ? `Compró · ${eur(r.importe)}` : r.l?.vendido === "no" ? "No compró" : "Sin marcar si compró"}</b>{r.venta && r.fechaCompra && <> · {dia(r.fechaCompra)} · {durTxt(horasEntre(r.entrada, r.fechaCompra))} desde que entró</>}</li>}
                              <li className="pn-rec-ult">Último mensaje: {fechaHora(r.ultimo)} · {int(r.n)} mensajes en la conversación{r.u && <> · {igLink(r.u)}</>}</li>
                            </ol>
                          </td></tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {!recFiltrados.length && <tr><td colSpan={ETAPAS.length + 4} className="pn-vacio">{Object.keys(datos.recorridos || {}).length ? "Nadie con estos filtros." : "Los recorridos se empiezan a guardar en la próxima actualización completa (cada hora)."}</td></tr>}
                </tbody>
              </table>
            </div>
            {recFiltrados.length > recMas && <button type="button" className="pn-link" onClick={() => setRecMas(recMas + 300)}>Ver más ({int(recFiltrados.length - recMas)} restantes)</button>}
            <p className="pn-sub">Solo aparecen las personas con conversación por Instagram (bienvenida, mensaje a seguidora, historia, comentario o mensaje suyo); las seguidoras a las que nadie escribió no tienen recorrido. La compra se marca en la llamada o se detecta sola cuando el correo coincide con Hotmart, Stripe o Whop.</p>
          </Seccion>
        )}

        {pestana === "historias" && (() => {
          const diaH = (iso: string) => fmtDia.format(new Date(iso));
          const horaH = (iso: string) => new Intl.DateTimeFormat("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
          const todas = Object.values(datos.historias || {}).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
          const lista = todas.filter((h) => diaH(h.fecha) >= desde && diaH(h.fecha) <= tope);
          const vistas = (h: HistoriaIG) => h.m.views || 0, alcance = (h: HistoriaIG) => h.m.reach || 0, resp = (h: HistoriaIG) => h.m.replies || 0;
          const salidas = (h: HistoriaIG) => h.nav?.tap_exit || 0;
          const tasa = (h: HistoriaIG) => (alcance(h) ? resp(h) / alcance(h) : 0);
          const enCurso = (h: HistoriaIG) => Date.now() - new Date(h.fecha).getTime() < 24 * 3600e3;
          const tot = lista.reduce((t, h) => ({ v: t.v + vistas(h), a: t.a + alcance(h), r: t.r + resp(h), s: t.s + salidas(h), c: t.c + (h.m.shares || 0), f: t.f + (h.m.follows || 0), p: t.p + (h.m.profile_visits || 0) }), { v: 0, a: 0, r: 0, s: 0, c: 0, f: 0, p: 0 });
          const orden = [...lista].sort((a, b) => ordenHist === "fecha" ? (a.fecha < b.fecha ? 1 : -1) : ordenHist === "vistas" ? vistas(b) - vistas(a) : ordenHist === "respuestas" ? resp(b) - resp(a) || vistas(b) - vistas(a) : tasa(b) - tasa(a) || resp(b) - resp(a));
          // Secuencias por día: cuánta gente llega a la última historia respecto a la primera.
          const porDia = new Map<string, HistoriaIG[]>();
          lista.forEach((h) => { const d = diaH(h.fecha); porDia.set(d, [...(porDia.get(d) || []), h]); });
          const dias = Array.from(porDia.entries()).sort((a, b) => (a[0] < b[0] ? 1 : -1));
          // Por hora de publicación y por tipo.
          const grupo = (clave: (h: HistoriaIG) => string) => {
            const m = new Map<string, { n: number; v: number; a: number; r: number }>();
            lista.forEach((h) => { const k = clave(h); const x = m.get(k) || { n: 0, v: 0, a: 0, r: 0 }; x.n++; x.v += vistas(h); x.a += alcance(h); x.r += resp(h); m.set(k, x); });
            return Array.from(m.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1));
          };
          const porFranja = grupo((h) => franjaHora(`0000-00-00T${horaH(h.fecha)}`));
          const porTipo = grupo((h) => (h.tipo === "VIDEO" ? "Vídeo" : "Imagen"));
          const p1 = (a: number, b: number) => (b ? `${(Math.round((1000 * a) / b) / 10).toLocaleString("es-ES")}%` : "—");
          return (
            <>
              <div className="pn-kpis">
                <Kpi destacado etiqueta="Historias" valor={int(lista.length)} pie={`${int(dias.length)} días con historias · ${nombrePeriodo}`} />
                <Kpi etiqueta="Visualizaciones medias" valor={int(lista.length ? tot.v / lista.length : null)} pie={`alcance medio ${int(lista.length ? tot.a / lista.length : null)} personas`} />
                <Kpi etiqueta="Respuestas" valor={int(tot.r)} pie={`${p1(tot.r, tot.a)} de quien las ve responde`} />
                <Kpi etiqueta="Salen de las historias" valor={p1(tot.s, tot.v)} pie="toques para salir ÷ visualizaciones" />
                <Kpi etiqueta="Desde historias" valor={int(tot.p)} pie={`visitas al perfil · ${int(tot.f)} seguidores · ${int(tot.c)} compartidas`} />
              </div>
              {!todas.length ? (
                <Seccion titulo="Empezando a guardar tus historias" sub="Instagram solo da las métricas de una historia mientras está publicada (24 horas), así que el panel las lee cada hora y las guarda. Las historias anteriores a hoy no se pueden recuperar.">
                  <p className="pn-sub">En cuanto haya historias guardadas aparecerán aquí, ordenadas por las que mejor funcionan.</p>
                </Seccion>
              ) : (
                <>
                  <Seccion titulo="Qué historias funcionan mejor" sub="«% respuesta» = respuestas ÷ personas que la vieron (alcance). Las historias de menos de 24 h siguen sumando: el panel las actualiza cada hora."
                    accion={<select className="pn-motivo" value={ordenHist} aria-label="Ordenar historias" onChange={(e) => setOrdenHist(e.target.value as typeof ordenHist)}>
                      <option value="tasa">Por % de respuesta</option><option value="respuestas">Por respuestas</option><option value="vistas">Por visualizaciones</option><option value="fecha">Más recientes</option>
                    </select>}>
                    <div className="pn-tablewrap">
                      <table className="pn-table pn-hist-tabla">
                        <thead><tr><th>Historia</th><th>Publicada</th><th className="r">Visualizaciones</th><th className="r">Alcance</th><th className="r">Respuestas</th><th className="r">% respuesta</th><th className="r">Compartida</th><th className="r">Visitas perfil</th><th className="r">Seguidores</th><th className="r">% salen</th></tr></thead>
                        <tbody>
                          {orden.slice(0, 200).map((h) => (
                            <tr key={h.id}>
                              <td className="pn-hist-celda">
                                <a href={h.enlace || "#"} target="_blank" rel="noopener noreferrer" className="pn-hist-mini" aria-label="Abrir la historia en Instagram">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  {h.img ? <img src={`/api/panel/historia-img?id=${h.id}`} alt="" loading="lazy" /> : <span>{h.tipo === "VIDEO" ? "▶" : "▢"}</span>}
                                </a>
                                <small>{h.texto ? h.texto.slice(0, 70) : h.tipo === "VIDEO" ? "Vídeo" : "Imagen"}</small>
                              </td>
                              <td>{dia(diaH(h.fecha))} · {horaH(h.fecha)}{enCurso(h) && <span className="pn-vivo">en curso</span>}</td>
                              <td className="r">{int(vistas(h))}</td><td className="r">{int(alcance(h))}</td><td className="r"><b>{int(resp(h))}</b></td><td className="r">{p1(resp(h), alcance(h))}</td>
                              <td className="r">{int(h.m.shares || 0)}</td><td className="r">{int(h.m.profile_visits || 0)}</td><td className="r">{int(h.m.follows || 0)}</td><td className="r">{p1(salidas(h), vistas(h))}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Seccion>
                  <Seccion titulo="Secuencias por día" sub="Cuánta gente aguanta hasta la última historia del día. Si la retención cae mucho a partir de una historia, esa es la que hace que se vayan.">
                    <div className="pn-tablewrap">
                      <table className="pn-table">
                        <thead><tr><th>Día</th><th className="r">Historias</th><th className="r">Vistas 1ª</th><th className="r">Vistas última</th><th className="r">Retención</th><th className="r">Respuestas</th><th>Dónde se van más</th></tr></thead>
                        <tbody>
                          {dias.map(([d, hs]) => {
                            const peor = hs.length > 1 ? hs.slice(0, -1).map((h, i) => ({ i, caida: vistas(h) ? 1 - vistas(hs[i + 1]) / vistas(h) : 0 })).sort((a, b) => b.caida - a.caida)[0] : null;
                            return (
                              <tr key={d}>
                                <td>{dia(d)}</td><td className="r">{hs.length}</td><td className="r">{int(vistas(hs[0]))}</td><td className="r">{int(vistas(hs[hs.length - 1]))}</td>
                                <td className="r">{p1(vistas(hs[hs.length - 1]), vistas(hs[0]))}</td><td className="r">{int(hs.reduce((t, h) => t + resp(h), 0))}</td>
                                <td>{peor && peor.caida > 0 ? `tras la ${peor.i + 1}ª (${horaH(hs[peor.i].fecha)}): −${Math.round(peor.caida * 100)}%` : "—"}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </Seccion>
                  <Seccion titulo="Por hora de publicación y por tipo" sub="Medias por historia. Con pocas historias en una franja, tómalo como orientativo.">
                    <div className="pn-tablewrap">
                      <table className="pn-table">
                        <thead><tr><th>Grupo</th><th className="r">Historias</th><th className="r">Visualizaciones medias</th><th className="r">Respuestas</th><th className="r">% respuesta</th></tr></thead>
                        <tbody>
                          {[...porFranja.map(([k, x]) => [`${k} h`, x] as const), ...porTipo.map(([k, x]) => [k, x] as const)].map(([k, x]) => (
                            <tr key={k}><td>{k}</td><td className="r">{x.n}</td><td className="r">{int(x.v / x.n)}</td><td className="r">{int(x.r)}</td><td className="r">{p1(x.r, x.a)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </Seccion>
                </>
              )}
            </>
          );
        })()}

        {pestana === "kpis" && (() => {
          const [y, mo] = mesKpi.split("-").map(Number);
          const ultimo = new Date(Date.UTC(y, mo, 0)).getUTCDate();
          const diasMes = Array.from({ length: ultimo }, (_, i) => `${mesKpi}-${String(i + 1).padStart(2, "0")}`).filter((d) => d <= hoy);
          const totalMes = sumarK(diasMes.map((d) => kpiDias.get(d)));
          const mover = (n: number) => { const t = new Date(Date.UTC(y, mo - 1 + n, 1)); setMesKpi(t.toISOString().slice(0, 7)); };
          const grupos = COLUMNAS_KPI.reduce<{ g: string; n: number }[]>((acc, c) => { const u = acc[acc.length - 1]; if (u && u.g === c.grupo) u.n++; else acc.push({ g: c.grupo, n: 1 }); return acc; }, []);
          const meses = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, "0")}`).filter((mm) => `${mm}-01` <= hoy);
          const totMesDe = (mm: string) => sumarK(Array.from(kpiDias.entries()).filter(([d]) => d.startsWith(mm) && d <= hoy).map(([, v]) => v));
          const copiar = () => {
            // Mismas columnas y orden que la hoja (sin «Aperturas enviadas», que la hoja no tiene); se pega en A11 sin cabecera.
            const cols = COLUMNAS_KPI.filter((c) => !c.soloPanel);
            const filas = diasMes.map((d) => [String(Number(d.slice(8))), ...cols.map((c) => crudoKpi(c, kpiDias.get(d) || {}))]);
            navigator.clipboard?.writeText(filas.map((f) => f.join("\t")).join("\n")).then(() => setAvisoKpi("Copiado: pégalo en la hoja en la celda A11 (día 1)."), () => setAvisoKpi("No se ha podido copiar."));
          };
          return (
            <>
              <div className="pn-sem-nav">
                <button type="button" className="pn-btn pn-btn-sec" onClick={() => mover(-1)} aria-label="Mes anterior">←</button>
                <div><b>{MESES_LARGOS[mo - 1][0].toUpperCase() + MESES_LARGOS[mo - 1].slice(1)} {y}</b><small>{diasMes.length ? `del 1 al ${Number(diasMes[diasMes.length - 1].slice(8))}` : "aún no ha empezado"}</small></div>
                <button type="button" className="pn-btn pn-btn-sec" onClick={() => mover(1)} aria-label="Mes siguiente" disabled={mesKpi >= hoy.slice(0, 7)}>→</button>
                {mesKpi !== hoy.slice(0, 7) && <button type="button" className="pn-link" onClick={() => setMesKpi(hoy.slice(0, 7))}>Volver a este mes</button>}
                <button type="button" className="pn-btn pn-btn-sec pn-kpi-copiar" onClick={copiar}>Copiar para Google Sheets</button>
                {avisoKpi && <span className="pn-sub" role="status">{avisoKpi}</span>}
              </div>
              <div className="pn-kpis">
                <Kpi destacado etiqueta="Total vendido" valor={kEur(totalMes.vendido || 0)} pie={`${kInt(totalMes.unidades)} ventas · ${kEur(totalMes.cash || 0)} recolectado`} />
                <Kpi etiqueta="Ofertas → agendas" valor={kPct(totalMes.agendadas || 0, totalMes.ofertas || 0)} pie={`${kInt(totalMes.ofertas)} ofertas · ${kInt(totalMes.agendadas)} agendadas`} />
                <Kpi etiqueta="Asistencia" valor={kPct(totalMes.tomadas || 0, totalMes.programadas || 0)} pie={`${kInt(totalMes.tomadas)} de ${kInt(totalMes.programadas)} llamadas${totalMes.sinMarcar ? ` · ${kInt(totalMes.sinMarcar)} sin marcar` : ""}`} tono={totalMes.sinMarcar ? "warn" : "neutro"} />
                <Kpi etiqueta="Cierre" valor={kPct(totalMes.ventasLlamada || 0, totalMes.calificadas || 0)} pie={`${kInt(totalMes.ventasLlamada)} ventas de ${kInt(totalMes.calificadas)} calificadas`} />
              </div>
              <div className="pn-tablewrap pn-kpi-wrap">
                <table className="pn-table pn-kpi-tabla">
                  <thead>
                    <tr className="pn-kpi-grupos"><th />{grupos.map((g) => <th key={g.g} colSpan={g.n}>{g.g}</th>)}</tr>
                    <tr><th>Día</th>{COLUMNAS_KPI.map((c) => <th key={c.titulo} className="r" title={c.ayuda}>{c.titulo}</th>)}</tr>
                  </thead>
                  <tbody>
                    {diasMes.map((d) => { const x = kpiDias.get(d) || {}; return (
                      <tr key={d} className={d === hoy ? "is-hoy" : undefined}>
                        <td title={fmtLargo.format(new Date(`${d}T12:00:00Z`))}>{Number(d.slice(8))}</td>
                        {COLUMNAS_KPI.map((c) => <td key={c.titulo} className={`r${c.ratio ? " pn-kpi-ratio" : ""}`}>{verKpi(c, x)}</td>)}
                      </tr>
                    ); })}
                    <tr className="pn-total"><td>Total</td>{COLUMNAS_KPI.map((c) => <td key={c.titulo} className="r">{verKpi(c, totalMes)}</td>)}</tr>
                  </tbody>
                </table>
              </div>
              <Seccion titulo={`Resumen ${y} por meses`} sub="Las mismas columnas sumadas por mes (los % y costes se calculan sobre el total del mes). Pulsa un mes para verlo día a día.">
                <div className="pn-tablewrap pn-kpi-wrap">
                  <table className="pn-table pn-kpi-tabla">
                    <thead><tr><th>Mes</th>{COLUMNAS_KPI.map((c) => <th key={c.titulo} className="r" title={c.ayuda}>{c.titulo}</th>)}</tr></thead>
                    <tbody>
                      {meses.map((mm) => { const x = totMesDe(mm); return (
                        <tr key={mm} className={mm === mesKpi ? "is-hoy" : undefined}>
                          <td><button type="button" className="pn-link" onClick={() => setMesKpi(mm)}>{MESES_LARGOS[Number(mm.slice(5)) - 1]}</button></td>
                          {COLUMNAS_KPI.map((c) => <td key={c.titulo} className={`r${c.ratio ? " pn-kpi-ratio" : ""}`}>{verKpi(c, x)}</td>)}
                        </tr>
                      ); })}
                      <tr className="pn-total"><td>{y}</td>{COLUMNAS_KPI.map((c) => <td key={c.titulo} className="r">{verKpi(c, sumarK(meses.map(totMesDe)))}</td>)}</tr>
                    </tbody>
                  </table>
                </div>
              </Seccion>
              <Seccion titulo="Cómo se mide cada columna" sub="Todo sale solo de Meta, Instagram, GoHighLevel, Hotmart, Stripe, Whop y tus ventas manuales. Lo único manual es marcar en la agenda si vino, si compró y el motivo.">
                <dl className="pn-kpi-def">{COLUMNAS_KPI.map((c) => <div key={c.titulo}><dt>{c.titulo}</dt><dd>{c.ayuda}</dd></div>)}</dl>
                <p className="pn-sub">Instagram solo deja descargar los seguidores de los últimos 30 días: lo anterior está desde que el panel empezó a guardarlos. Conversaciones, ofertas y datos se leen de los mensajes de Instagram (desde finales de julio de 2026) y se actualizan cada hora.</p>
              </Seccion>
            </>
          );
        })()}

        {pestana === "informe" && esAdmin && (
          <Seccion titulo="Informe para el consultor" sub="Dos informes: «Negocio» y «Setting y llamadas». Se rellenan solos con los datos del panel; puedes corregir cualquier casilla y luego descargarlo en Excel (una hoja por informe) o copiarlo para enviarlo.">
            <InformeConsultor auto={autoInforme} guardadosIniciales={datos.informeConsultor || {}} hoy={hoy} />
          </Seccion>
        )}

        {pestana === "agenda" && (
          <>
            <div className="pn-sem-nav">
              <button type="button" className="pn-btn pn-btn-sec" onClick={() => setSemana((x) => x - 1)} aria-label="Semana anterior">←</button>
              <div><b>{semana === 0 ? "Esta semana" : semana === 1 ? "La semana que viene" : semana === -1 ? "La semana pasada" : `Semana del ${dia(lunes)}`}</b><small>{dia(lunes)} – {dia(sumarDias(lunes, 6))}</small></div>
              <button type="button" className="pn-btn pn-btn-sec" onClick={() => setSemana((x) => x + 1)} aria-label="Semana siguiente">→</button>
              {semana !== 0 && <button type="button" className="pn-link" onClick={() => setSemana(0)}>Volver a esta semana</button>}
              <button type="button" className="pn-btn pn-agendar-btn" onClick={() => (formCita ? setFormCita(null) : (setFormBloqueo(null), abrirAgendar()))} aria-expanded={Boolean(formCita)}>{formCita ? "Cerrar" : "+ Agendar llamada"}</button>
              <button type="button" className="pn-btn pn-btn-sec" onClick={() => (formBloqueo ? setFormBloqueo(null) : abrirBloqueo())} aria-expanded={Boolean(formBloqueo)}>{formBloqueo ? "Cerrar" : "Bloquear hora"}</button>
            </div>
            {formBloqueo && (
              <form className="pn-form pn-agendar" onSubmit={guardarBloqueo}>
                <label>Calendario
                  <select required value={formBloqueo.calendario} onChange={(ev) => setFormBloqueo({ ...formBloqueo, calendario: ev.target.value })}>
                    {!calendariosGhl.length && <option value="">Cargando…</option>}
                    {calendariosGhl.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {c.minutos} min</option>)}
                  </select>
                </label>
                <label>Día<input type="date" required min={hoy} value={formBloqueo.dia} onChange={(ev) => setFormBloqueo({ ...formBloqueo, dia: ev.target.value })} /></label>
                <label>Desde<input type="time" required step={300} value={formBloqueo.desde} onChange={(ev) => setFormBloqueo({ ...formBloqueo, desde: ev.target.value })} /></label>
                <label>Hasta (opcional)<input type="time" step={300} value={formBloqueo.hasta} onChange={(ev) => setFormBloqueo({ ...formBloqueo, hasta: ev.target.value })} /></label>
                <label className="pn-form-ancho">Nota (qué es)<input type="text" autoComplete="off" placeholder="Ej.: Amanda, médico, grabación…" value={formBloqueo.titulo} onChange={(ev) => setFormBloqueo({ ...formBloqueo, titulo: ev.target.value })} /></label>
                <p className="pn-sub pn-form-ancho">La hora queda ocupada en GoHighLevel y nadie puede reservarla. No crea ninguna ficha ni envía avisos. Sin «Hasta», dura lo mismo que una llamada.</p>
                {errBloqueo && <p className="pn-err pn-form-ancho" role="alert">{errBloqueo}</p>}
                <div className="pn-form-ancho"><button type="submit" className="pn-btn" disabled={guardandoBloqueo || !formBloqueo.calendario}>{guardandoBloqueo ? "Bloqueando…" : "Bloquear hora"}</button></div>
              </form>
            )}
            {okCita && <p className="pn-ok" role="status">{okCita}</p>}
            {formCita && (
              <form className="pn-form pn-agendar" onSubmit={guardarCita}>
                <label>Calendario
                  <select required value={formCita.calendario} onChange={(ev) => setFormCita({ ...formCita, calendario: ev.target.value, hora: "" })}>
                    {!calendariosGhl.length && <option value="">Cargando…</option>}
                    {calendariosGhl.map((c) => <option key={c.id} value={c.id}>{c.nombre} · {c.minutos} min</option>)}
                  </select>
                </label>
                <label>Día<input type="date" required min={hoy} value={formCita.dia} onChange={(ev) => setFormCita({ ...formCita, dia: ev.target.value, hora: "" })} /></label>
                <div className="pn-form-ancho pn-huecos">
                  <span>Hora {formCita.hora && <b>· {formCita.hora}</b>}</span>
                  {huecos === null ? <small>Buscando huecos libres…</small> : huecos.length ? (
                    <div className="pn-chips" role="group" aria-label="Huecos libres">
                      {huecos.map((h) => <button key={h} type="button" aria-pressed={formCita.hora === h} onClick={() => setFormCita({ ...formCita, hora: h })}>{h}</button>)}
                    </div>
                  ) : <small>No hay huecos libres ese día en este calendario.</small>}
                  <label className="pn-huecos-otra">Otra hora<input type="time" step={300} value={huecos?.includes(formCita.hora) ? "" : formCita.hora} onChange={(ev) => setFormCita({ ...formCita, hora: ev.target.value })} /></label>
                </div>
                <label>Nombre<input type="text" required autoComplete="off" value={formCita.nombre} onChange={(ev) => setFormCita({ ...formCita, nombre: ev.target.value })} /></label>
                <label>Instagram (opcional)<input type="text" autoComplete="off" placeholder="@usuario" value={formCita.instagram} onChange={(ev) => setFormCita({ ...formCita, instagram: ev.target.value })} /></label>
                <label>Correo<input type="email" autoComplete="off" value={formCita.email} onChange={(ev) => setFormCita({ ...formCita, email: ev.target.value })} /></label>
                <label>Teléfono<input type="tel" autoComplete="off" placeholder="600 000 000" value={formCita.telefono} onChange={(ev) => setFormCita({ ...formCita, telefono: ev.target.value })} /></label>
                <p className="pn-sub pn-form-ancho">Se crea en GoHighLevel con su ficha (si ya existe por correo o teléfono, se usa esa) y se envían las confirmaciones que tenga configuradas el calendario. Hace falta el correo o el teléfono.</p>
                {errCita && <p className="pn-err pn-form-ancho" role="alert">{errCita}</p>}
                <div className="pn-form-ancho"><button type="submit" className="pn-btn" disabled={guardandoCita || !formCita.calendario}>{guardandoCita ? "Agendando…" : "Agendar llamada"}</button></div>
              </form>
            )}
            <div className="pn-kpis">
              <Kpi destacado etiqueta="Llamadas" valor={int(resSemana.total)} pie={`${int(resSemana.proximas)} por hacer · ${int(resSemana.canceladas)} canceladas`} />
              <Kpi etiqueta="Vinieron" valor={int(resSemana.vinieron)} pie={`${int(resSemana.novinieron)} no vinieron`} tono={resSemana.vinieron + resSemana.novinieron ? tonoObjetivo(ratio(resSemana.vinieron, resSemana.vinieron + resSemana.novinieron), OBJETIVOS.vienen) : "neutro"} />
              <Kpi etiqueta="Ventas" valor={int(resSemana.vendidas)} pie={resSemana.facturado ? `${eur(resSemana.facturado)} facturados` : "en llamadas de esta semana"} />
              <Kpi etiqueta="Por marcar" valor={int(resSemana.sinMarcar)} pie="llamadas pasadas sin resultado" tono={resSemana.sinMarcar ? "warn" : "ok"} />
            </div>
            {error && <p className="pn-err" role="alert">{error}</p>}
            <div className="pn-sem">
              {diasSemana.map((d, i) => {
                const delDia = agendaSemana.filter((l) => String(l.fecha).slice(0, 10) === d);
                const bloqDia = bloqueos.filter((b) => String(b.inicio).slice(0, 10) === d);
                const elementos = [...bloqDia.map((b) => ({ t: String(b.inicio), b, l: null as (typeof delDia)[number] | null })), ...delDia.map((l) => ({ t: String(l.fecha), b: null as Bloqueo | null, l }))]
                  .sort((x, y) => x.t.localeCompare(y.t));
                return (
                  <section key={d} className={`pn-sem-dia${d === hoy ? " is-hoy" : ""}${d < hoy ? " is-pasado" : ""}`} aria-label={`${DIAS_SEM[i]} ${dia(d)}`}>
                    <header><b>{DIAS_SEM[i]}</b><span>{dia(d)}</span>{d === hoy && <span className="pn-vivo">hoy</span>}</header>
                    {elementos.length ? elementos.map(({ b, l }) => {
                      if (b) return (
                        <article key={b.id} className="pn-cita is-bloqueo">
                          <div className="pn-cita-top"><span className="pn-cita-hora">{String(b.inicio).slice(11, 16)}–{String(b.fin).slice(11, 16)}</span><span className="pn-pill tono-neutro">Bloqueada</span></div>
                          <b className="pn-cita-nombre">{b.titulo || "Hora bloqueada"}</b>
                          {new Date(b.fin).getTime() > Date.now() && (
                            <div className="pn-cita-acciones"><button type="button" className="pn-cita-btn" disabled={citaOcupada === b.id} onClick={() => quitarBloqueo(b)}>{citaOcupada === b.id ? "…" : "Quitar bloqueo"}</button></div>
                          )}
                        </article>
                      );
                      if (!l) return null;
                      const [txt, tono] = estadoLlamada(l);
                      return (
                        <article key={l.id} className={`pn-cita tono-${tono}${l.cancelada ? " is-cancelada" : ""}`}>
                          <div className="pn-cita-top"><span className="pn-cita-hora">{String(l.fecha).slice(11, 16)}</span><span className={`pn-pill tono-${tono}`}>{txt}</span></div>
                          <b className="pn-cita-nombre">{l.nombre || "Sin nombre"}</b>
                          <div className="pn-cita-datos">
                            {l.instagram && <a href={`https://instagram.com/${l.instagram}`} target="_blank" rel="noopener noreferrer">@{l.instagram}</a>}
                            {l.telefono && <a href={`tel:${l.telefono}`}>{l.telefono}</a>}
                            {l.setter === "sí" && <span className="pn-pill tono-neutro">la agendó el setter</span>}
                          </div>
                          {enGHL(l) && !l.cancelada && (!l.pasada || l.asistio === "no") && (
                            reprogramando?.id === l.id ? (
                              <form className="pn-cita-repro" onSubmit={(ev) => { ev.preventDefault(); accionCita(l.id, "reprogramar", reprogramando.fecha); }}>
                                <input type="date" required value={reprogramando.fecha.slice(0, 10)} min={hoy} aria-label={`Nuevo día para ${l.nombre}`}
                                  onChange={(ev) => setReprogramando({ id: l.id, fecha: `${ev.target.value}T${reprogramando.fecha.slice(11, 16)}` })} />
                                <input type="time" required value={reprogramando.fecha.slice(11, 16)} step={300} aria-label={`Nueva hora para ${l.nombre}`}
                                  onChange={(ev) => setReprogramando({ id: l.id, fecha: `${reprogramando.fecha.slice(0, 10)}T${ev.target.value}` })} />
                                <div>
                                  <button type="submit" className="pn-cita-btn is-principal" disabled={citaOcupada === l.id}>{citaOcupada === l.id ? "Guardando…" : "Guardar"}</button>
                                  <button type="button" className="pn-cita-btn" onClick={() => setReprogramando(null)}>Volver</button>
                                </div>
                              </form>
                            ) : (
                              <div className="pn-cita-acciones">
                                <button type="button" className="pn-cita-btn" disabled={citaOcupada === l.id} onClick={() => setReprogramando({ id: l.id, fecha: String(l.fecha).slice(0, 16) })}>Reprogramar</button>
                                {!l.pasada && <button type="button" className="pn-cita-btn is-peligro" disabled={citaOcupada === l.id} onClick={() => cancelarCita(l)}>{citaOcupada === l.id ? "…" : "Cancelar"}</button>}
                              </div>
                            )
                          )}
                          {l.pasada && !l.cancelada && (
                            <div className="pn-cita-marcar">
                              <span>¿Vino?</span><SiNo valor={l.asistio} etiqueta={`¿Vino ${l.nombre}?`} onCambio={(v) => marcar(l.id, { asistio: v })} />
                              <span>¿Compró?</span><SiNo valor={l.vendido} etiqueta={`¿Compró ${l.nombre}?`} desactivado={l.asistio !== "si"} onCambio={(v) => marcar(l.id, { asistio: "si", vendido: v })} />
                              {l.vendido === "si" && l.importe ? <span className="pn-cita-imp">{eur(l.importe)}{l.auto ? " · auto" : ""}</span> : null}
                              {motivosPara(l) && (
                                <select className={`pn-motivo pn-motivo-cita${resultados[l.id]?.motivo ? "" : " is-vacio"}`} value={resultados[l.id]?.motivo || ""} aria-label="Motivo" onChange={(ev) => marcar(l.id, { motivo: ev.target.value || undefined })}>
                                  <option value="">{l.vendido === "si" ? "¿Por qué compró?" : l.vendido === "no" ? "¿Por qué no compró?" : "¿Por qué no vino?"}</option>
                                  {motivosPara(l)!.map((m) => <option key={m}>{m}</option>)}
                                </select>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    }) : <p className="pn-sem-vacio">Sin llamadas</p>}
                  </section>
                );
              })}
            </div>
            <p className="pn-sub">Llamadas y horas bloqueadas del calendario de GoHighLevel (se actualiza cada hora). Cancelar, reprogramar y bloquear se hacen también en GoHighLevel. «¿Vino?» y «¿Compró?» se guardan solo en el panel (así no se le vuelven a mandar avisos). El importe se pone en «Llamadas y ventas».</p>
          </>
        )}

        {pestana === "estudio" && (
          <>
            {!estudio ? (
              <Seccion titulo="Todavía no hay ningún estudio" sub="Cada noche Claude revisa los números del panel, lee las conversaciones de Instagram donde más gente se pierde, estudia tu contenido, el de las cuentas del sector y tus anuncios, y deja aquí propuestas concretas para probar.">
                <p className="pn-sub">El primero aparecerá mañana por la mañana.</p>
              </Seccion>
            ) : (
              <>
                <div className="pn-est-cab">
                  <div>
                    <span className="pn-cuello-eti">Estudio del {dia(estudio.fecha)}</span>
                    <h2>{estudio.titular}</h2>
                  </div>
                  {datos.estudios.length > 1 && (
                    <label className="pn-est-sel">Ver otro día
                      <select value={estudioSel} onChange={(ev) => setEstudioSel(Number(ev.target.value))}>
                        {datos.estudios.map((x, i) => <option key={x.id} value={i}>{dia(x.fecha)} · {x.titular.slice(0, 50)}</option>)}
                      </select>
                    </label>
                  )}
                </div>
                {estudio.cuello?.paso && (
                  <div className={`pn-cuello tono-${estudio.cuello.tasa != null && estudio.cuello.objetivo ? tonoObjetivo(estudio.cuello.tasa, estudio.cuello.objetivo) : "warn"}`}>
                    <span className="pn-cuello-eti">Cuello de botella detectado</span>
                    <strong>{estudio.cuello.paso}{estudio.cuello.tasa != null && ` · ${estudio.cuello.tasa}%`}{estudio.cuello.objetivo ? ` (objetivo ${estudio.cuello.objetivo}%)` : ""}</strong>
                    {estudio.cuello.detalle && <p className="pn-est-txt">{estudio.cuello.detalle}</p>}
                  </div>
                )}
                {estudio.secciones.map((sec, si) => (
                  <Seccion key={`${sec.titulo}-${si}`} titulo={sec.titulo} sub={sec.intro}>
                    <div className="pn-est-items">
                      {sec.items.map((it, ii) => (
                        <article key={ii} className="pn-est-item">
                          <div className="pn-est-item-top">{it.etiqueta && <span className={`pn-pill ${/alta|urgente/i.test(it.etiqueta) ? "tono-bad" : /media/i.test(it.etiqueta) ? "tono-warn" : "tono-neutro"}`}>{it.etiqueta}</span>}<h3>{it.titulo}</h3></div>
                          {it.texto && <p className="pn-est-txt">{it.texto}</p>}
                          {it.bloque && (
                            <div className="pn-est-bloque">
                              <pre>{it.bloque}</pre>
                              <button type="button" className="pn-link" onClick={() => copiar(`${si}-${ii}`, it.bloque || "")}>{copiado === `${si}-${ii}` ? "Copiado ✓" : "Copiar"}</button>
                            </div>
                          )}
                          {it.medir && <p className="pn-est-medir"><b>Cómo sabremos si funciona:</b> {it.medir}</p>}
                        </article>
                      ))}
                    </div>
                  </Seccion>
                ))}
                {estudio.fuentes && estudio.fuentes.length > 0 && (
                  <details className="pn-ayuda"><summary>Fuentes consultadas</summary><ul className="pn-est-fuentes">{estudio.fuentes.map((f) => <li key={f}>{/^https?:\/\//.test(f) ? <a href={f} target="_blank" rel="noopener noreferrer">{f}</a> : f}</li>)}</ul></details>
                )}
              </>
            )}
            <Seccion titulo="Cuentas del sector que se estudian" sub="Cuentas profesionales de Instagram (de creadoras o negocios) cuyo contenido se analiza cada noche: qué publicaciones traen más comentarios e interacción. Una por línea.">
              <div className="pn-est-cuentas">
                <textarea rows={6} value={cuentasTxt} onChange={(ev) => setCuentasTxt(ev.target.value)} placeholder={"@cuenta1\n@cuenta2"} aria-label="Cuentas del sector" />
                <div><button type="button" className="pn-btn" onClick={guardarCuentas}>Guardar cuentas</button>{msgCuentas && <p className="pn-sub">{msgCuentas}</p>}</div>
              </div>
            </Seccion>
          </>
        )}

        {pestana === "anuncios" && (
          !conexiones.meta ? <p className="pn-aviso">Meta Ads no está conectado: faltan META_ACCESS_TOKEN y META_AD_ACCOUNT_ID en Vercel.</p> :
          !hayAnuncios ? <p className="pn-aviso">Meta está conectado; los anuncios aparecerán en la próxima actualización.</p> : (
          <>
            <div className="pn-coste-modo">
              <div className="pn-chips" role="group" aria-label="Qué gastos se cuentan">
                <button type="button" aria-pressed={incluirGastos} onClick={() => setIncluirGastos(true)}>Anuncios + otros gastos de captación</button>
                <button type="button" aria-pressed={!incluirGastos} onClick={() => setIncluirGastos(false)}>Solo anuncios</button>
              </div>
              <p className="pn-sub">{incluirGastos ? <>Los costes por bienvenida, conversación, agenda y venta usan <b>{eur(costeCaptacion)}</b>: {eur(anuncios.gasto)} de Meta Ads + {eur(gastosPeriodo.captacion)} de otros gastos de captación del periodo. <button type="button" className="pn-link" onClick={() => irA("gastos")}>Editar gastos →</button></> : <>Solo el gasto de Meta Ads: {eur(anuncios.gasto)}.</>}</p>
            </div>
            <Seccion titulo="¿Son rentables los anuncios? Seguidoras → responden → llamada → venta"
              sub="Cada fila sigue a las personas que entraron ese día o esa semana: qué pasó después con ellas, aunque la llamada o la venta llegaran días más tarde. Las cohortes de menos de 14 días aún están «madurando» (les faltan ventas por llegar)."
              accion={<div className="pn-rent-ctl">
                <div className="pn-chips" role="group" aria-label="Quién cuenta">
                  <button type="button" aria-pressed={rentOrigen === "nuevas"} onClick={() => setRentOrigen("nuevas")}>Seguidoras nuevas</button>
                  <button type="button" aria-pressed={rentOrigen === "todas"} onClick={() => setRentOrigen("todas")}>Todas las entradas</button>
                </div>
                <div className="pn-chips" role="group" aria-label="Agrupar">
                  <button type="button" aria-pressed={rentVista === "semana"} onClick={() => setRentVista("semana")}>Por semana</button>
                  <button type="button" aria-pressed={rentVista === "dia"} onClick={() => setRentVista("dia")}>Por día</button>
                </div>
              </div>}>
              <div className="pn-kpis">
                <Kpi destacado etiqueta="Retorno de los anuncios" valor={totRent.gasto ? `${(totRent.facturacion / totRent.gasto).toLocaleString("es-ES", { maximumFractionDigits: 1 })}x` : "—"} pie={`${eur(totRent.facturacion)} vendidos a estas personas por ${eur(totRent.gasto)} de Meta Ads`} />
                <Kpi etiqueta="Seguidoras nuevas" valor={int(totRent.seguidoras)} pie={`${eur2(coste(totRent.gasto, totRent.seguidoras))} cada una · el setter escribió a ${int(totRent.contactadas)} (${pct(ratio(totRent.contactadas, totRent.seguidoras))})`} />
                <Kpi etiqueta="Responden" valor={int(totRent.responden)} pie={`${pct(ratio(totRent.responden, totRent.contactadas))} de las contactadas · ${eur2(coste(totRent.gasto, totRent.responden))} cada una`} />
                <Kpi etiqueta="Llegan a llamada" valor={int(totRent.agendan)} pie={`${pct(ratio(totRent.agendan, totRent.responden))} de las que responden · ${eur(coste(totRent.gasto, totRent.agendan))} cada una`} />
                <Kpi etiqueta="Compran" valor={int(totRent.compran)} pie={`${pct(ratio(totRent.compran, totRent.agendan))} de las llamadas · ${eur(coste(totRent.gasto, totRent.compran))} por venta`} />
              </div>
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>{rentVista === "semana" ? "Semana" : "Día"}</th><th className="r">Gasto</th><th className="r">Seguidoras nuevas</th><th className="r">Contactadas</th><th className="r">Responden</th><th className="r">Llamada</th><th className="r">Vienen</th><th className="r">Compran</th><th className="r">Facturado</th><th className="r">€ / llamada</th><th className="r">€ / venta</th><th>Veredicto</th></tr></thead>
                  <tbody>
                    {filasRent.slice().reverse().map((f) => { const [v, tono] = veredicto(f); return (
                      <tr key={f.clave}>
                        <td>{rentVista === "semana" ? `${dia(f.desde)} – ${dia(f.hasta)}` : dia(f.desde)}</td>
                        <td className="r">{eur(f.gasto)}</td><td className="r">{int(f.seguidoras)}</td><td className="r">{int(f.contactadas)}</td>
                        <td className="r">{int(f.responden)} <span className="pn-sub">{pct(ratio(f.responden, f.contactadas))}</span></td>
                        <td className="r">{int(f.agendan)}</td><td className="r">{int(f.vienen)}</td><td className="r"><b>{int(f.compran)}</b></td><td className="r">{eur(f.facturacion)}</td>
                        <td className="r">{eur(coste(f.gasto, f.agendan))}</td><td className="r">{eur(coste(f.gasto, f.compran))}</td>
                        <td><span className={`pn-pill tono-${tono}`}>{v}</span></td>
                      </tr>
                    ); })}
                    <tr className="pn-total"><td>Total</td><td className="r">{eur(totRent.gasto)}</td><td className="r">{int(totRent.seguidoras)}</td><td className="r">{int(totRent.contactadas)}</td><td className="r">{int(totRent.responden)}</td><td className="r">{int(totRent.agendan)}</td><td className="r">{int(totRent.vienen)}</td><td className="r">{int(totRent.compran)}</td><td className="r">{eur(totRent.facturacion)}</td><td className="r">{eur(coste(totRent.gasto, totRent.agendan))}</td><td className="r">{eur(coste(totRent.gasto, totRent.compran))}</td><td><span className={`pn-pill tono-${veredicto(totRent)[1]}`}>{veredicto(totRent)[0]}</span></td></tr>
                  </tbody>
                </table>
              </div>
              <p className="pn-sub">Veredicto: rentable si lo vendido a esas personas es al menos 3 veces el gasto en anuncios; «justo» entre 1 y 3; «no rentable» por debajo de 1. Solo cuenta Meta Ads; con el resto de gastos de captación, mira «Gastos y beneficio». Las seguidoras nuevas incluyen también las orgánicas: Meta no dice cuáles vienen del anuncio.</p>
            </Seccion>
            {rentCampanas.length > 0 && (
              <Seccion titulo="Para el Ads Manager: estimación por campaña" sub="Los resultados de cada día se reparten entre las campañas según lo que gastó cada una ese día. Es una estimación (Meta no dice qué anuncio trajo a cada seguidora), pero sirve para ver qué campañas acompañan a los días que venden.">
                <div className="pn-tablewrap">
                  <table className="pn-table">
                    <thead><tr><th>Campaña</th><th className="r">Gasto</th><th className="r">Seguidoras (est.)</th><th className="r">€ / seguidora</th><th className="r">Responden (est.)</th><th className="r">Llamadas (est.)</th><th className="r">Ventas (est.)</th><th className="r">Facturado (est.)</th><th>Veredicto</th></tr></thead>
                    <tbody>
                      {rentCampanas.map((c) => { const [v, tono] = veredicto(c); return (
                        <tr key={c.campana}>
                          <td className="pn-td-larga">{c.campana}</td><td className="r">{eur(c.gasto)}</td><td className="r">{int(c.seguidoras)}</td><td className="r">{eur2(coste(c.gasto, c.seguidoras))}</td>
                          <td className="r">{c.responden.toLocaleString("es-ES", { maximumFractionDigits: 1 })}</td><td className="r">{c.agendan.toLocaleString("es-ES", { maximumFractionDigits: 1 })}</td><td className="r">{c.compran.toLocaleString("es-ES", { maximumFractionDigits: 1 })}</td><td className="r">{eur(c.facturacion)}</td>
                          <td><span className={`pn-pill tono-${tono}`}>{v}</span></td>
                        </tr>
                      ); })}
                    </tbody>
                  </table>
                </div>
              </Seccion>
            )}
            <div className="pn-kpis">
              <Kpi destacado etiqueta="Gasto en anuncios" valor={eur(anuncios.gasto)} pie={`${eur(anuncios.gasto / dias)} al día · ${int(anuncios.campanas.length)} campañas`} spark={diasAnuncios.map((d) => d.gasto)} />
              <Kpi destacado etiqueta="Coste por seguidor" valor={eur2(coste(anuncios.gasto, anuncios.seguidoresIg))} pie={anuncios.diasIg ? `${int(anuncios.seguidoresIg)} seguidores nuevos en Instagram` : "sin datos de seguidores todavía"} spark={diasAnuncios.map((d) => d.seguidores || 0)} />
              <Kpi destacado etiqueta="Coste por bienvenida" valor={eur2(coste(baseCoste, aperturas.tot.b_env))} pie={`${int(aperturas.tot.b_env)} bienvenidas del setter`} />
              <Kpi destacado etiqueta="Coste por conversación" valor={eur2(coste(baseCoste, e.conversan))} pie={`${int(e.conversan)} personas responden y conversan`} />
              <Kpi destacado etiqueta="Coste por agenda" valor={eur(coste(baseCoste, ventas.reservadas))} pie={`${int(ventas.reservadas)} llamadas agendadas`} />
              <Kpi destacado etiqueta="Coste por venta" valor={eur(coste(baseCoste, hayVentasAuto ? ventasPeriodo.nVentas : ventas.cerradas))} pie={`${int(hayVentasAuto ? ventasPeriodo.nVentas : ventas.cerradas)} ventas nuevas`} />
              <Kpi etiqueta={incluirGastos ? "Retorno de la captación" : "Retorno (ROAS)"} valor={baseCoste ? `${(facturacionMostrada / baseCoste).toLocaleString("es-ES", { maximumFractionDigits: 1 })}x` : "—"} tono={!baseCoste ? "neutro" : facturacionMostrada / baseCoste >= 3 ? "ok" : facturacionMostrada / baseCoste >= 1 ? "warn" : "bad"} pie={`${eur(facturacionMostrada)} facturados${cashMostrado != null ? ` (${eur(cashMostrado)} cobrados)` : ""} por ${eur(baseCoste)}`} />
              <Kpi etiqueta="CPM · coste por clic" valor={eur2(cpm)} pie={`${int(anuncios.impresiones)} impresiones · ${eur2(coste(anuncios.gasto, anuncios.clics))} por clic`} />
            </div>
            <Seccion titulo="Gasto y seguidores cada día" sub="Barras: gasto del día. Al pasar por encima: seguidores nuevos de Instagram ese día y cuánto costó cada uno.">
              <Barras
                filas={diasAnuncios.map((d) => ({ x: d.fecha, g: Math.round(d.gasto), s: d.seguidores ?? -1, b: d.bienvenidas ?? -1 }))}
                series={[{ clave: "g", nombre: "Gasto (€)", color: "#343337" }]}
                etiqueta={dia} extra={(f) => `${num(f.s) >= 0 ? `${int(num(f.s))} seguidores · ${eur2(coste(num(f.g), num(f.s)))} c/u` : "seguidores: sin dato"}${num(f.b) >= 0 ? ` · ${int(num(f.b))} bienvenidas` : ""}`}
                vacio="Sin gasto en este periodo."
              />
            </Seccion>
            <Seccion titulo="Detalle por día" sub="Los seguidores nuevos son todos los de Instagram ese día (anuncios y orgánico). Meta no separa los que vienen del anuncio.">
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Día</th><th className="r">Gasto</th><th className="r">Seguidores nuevos</th><th className="r">€ / seguidor</th><th className="r">Bienvenidas</th><th className="r">€ / bienvenida</th><th className="r">Clics</th></tr></thead>
                  <tbody>
                    {diasAnuncios.slice().reverse().map((d) => (
                      <tr key={d.fecha}>
                        <td>{dia(d.fecha)}{d.fecha === hoy && <span className="pn-vivo">hoy</span>}</td>
                        <td className="r">{eur2(d.gasto)}</td><td className="r">{int(d.seguidores)}</td><td className="r">{eur2(coste(d.gasto, d.seguidores || 0))}</td>
                        <td className="r">{int(d.bienvenidas)}</td><td className="r">{eur2(coste(d.gasto, d.bienvenidas || 0))}</td><td className="r">{int(d.clics)}</td>
                      </tr>
                    ))}
                    <tr className="pn-total">
                      <td>Total</td><td className="r">{eur2(anuncios.gasto)}</td><td className="r">{int(anuncios.seguidoresIg)}</td><td className="r">{eur2(coste(anuncios.gasto, anuncios.seguidoresIg))}</td>
                      <td className="r">{int(aperturas.tot.b_env)}</td><td className="r">{eur2(coste(anuncios.gasto, aperturas.tot.b_env))}</td><td className="r">{int(anuncios.clics)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Seccion>
            <Seccion titulo="Campañas" sub={`Gasto ${nombrePeriodo}, de mayor a menor.`}>
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Campaña</th><th className="r">Gasto</th><th className="r">% del gasto</th><th className="r">Anuncios</th><th className="r">Días activa</th><th className="r">Impresiones</th><th className="r">Clics</th><th className="r">€ / clic</th><th className="r">CPM</th></tr></thead>
                  <tbody>
                    {anuncios.campanas.map((c) => (
                      <tr key={c.campana}>
                        <td className="pn-td-larga">{c.campana}</td><td className="r">{eur2(c.gasto)}</td><td className="r">{pct(ratio(c.gasto, anuncios.gasto))}</td>
                        <td className="r">{int(c.anuncios.size)}</td><td className="r">{int(c.dias.size)}</td><td className="r">{int(c.impresiones)}</td><td className="r">{int(c.clics)}</td>
                        <td className="r">{eur2(coste(c.gasto, c.clics))}</td><td className="r">{eur2(c.impresiones ? (1000 * c.gasto) / c.impresiones : null)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Seccion>
            <Seccion titulo="Anuncios" sub="Cada anuncio con su gasto y rendimiento en el periodo.">
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Anuncio</th><th className="r">Gasto</th><th className="r">Último día con gasto</th><th className="r">Impresiones</th><th className="r">Clics</th><th className="r">CTR</th><th className="r">€ / clic</th></tr></thead>
                  <tbody>
                    {anuncios.anuncios.map((a) => (
                      <tr key={`${a.campana}|${a.anuncio}|${a.ultimo}`}>
                        <td className="pn-td-larga"><b>{a.anuncio}</b><small>{a.campana}</small></td><td className="r">{eur2(a.gasto)}</td><td className="r">{a.ultimo ? dia(a.ultimo) : "—"}</td>
                        <td className="r">{int(a.impresiones)}</td><td className="r">{int(a.clics)}</td>
                        <td className="r">{a.impresiones ? `${((100 * a.clics) / a.impresiones).toLocaleString("es-ES", { maximumFractionDigits: 1 })}%` : "—"}</td><td className="r">{eur2(coste(a.gasto, a.clics))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Seccion>
          </>
          )
        )}

        {pestana === "gastos" && (
          <>
            <div className="pn-kpis">
              <Kpi destacado etiqueta="Gastos del periodo" valor={eur(gastoTotal)} pie={`${eur(anuncios.gasto)} Meta Ads + ${eur(gastosPeriodo.total)} otros`} />
              <Kpi destacado etiqueta="Coste de captación" valor={eur(costeCaptacion)} pie={`${eur(anuncios.gasto)} anuncios + ${eur(gastosPeriodo.captacion)} otros de captación`} />
              {cashMostrado != null && <Kpi destacado etiqueta="Beneficio (caja)" valor={eur(cashMostrado - gastoTotal)} tono={cashMostrado - gastoTotal >= 0 ? "ok" : "bad"} pie={`margen ${pct(ratio(cashMostrado - gastoTotal, cashMostrado))} del cash collect`} />}
              <Kpi destacado etiqueta="Beneficio (facturación)" valor={eur(facturacionMostrada - gastoTotal)} tono={facturacionMostrada - gastoTotal >= 0 ? "ok" : "bad"} pie={`margen ${pct(ratio(facturacionMostrada - gastoTotal, facturacionMostrada))} de lo facturado`} />
              <Kpi etiqueta="Coste por conversación" valor={eur2(coste(costeCaptacion, e.conversan))} pie={`${int(e.conversan)} conversaciones`} />
              <Kpi etiqueta="Coste por agenda" valor={eur(coste(costeCaptacion, ventas.reservadas))} pie={`${int(ventas.reservadas)} agendas`} />
              <Kpi etiqueta="Coste por venta (CAC)" valor={eur(coste(costeCaptacion, hayVentasAuto ? ventasPeriodo.nVentas : ventas.cerradas))} pie={`${int(hayVentasAuto ? ventasPeriodo.nVentas : ventas.cerradas)} ventas nuevas · ticket ${eur(ticketMostrado)}`} />
              <Kpi etiqueta="Retorno de la captación" valor={costeCaptacion ? `${(facturacionMostrada / costeCaptacion).toLocaleString("es-ES", { maximumFractionDigits: 1 })}x` : "—"} pie="facturación ÷ coste de captación" />
            </div>
            <Seccion titulo="Tus gastos" sub={`Los mensuales se reparten por días: en "${nombrePeriodo}" cuenta solo la parte de esos días. Marca "captación" en lo que sirve para conseguir clientas (marketing, consultoría, setter…): entra en el coste por conversación, agenda y venta. Todo entra en el beneficio. Meta Ads se suma solo.`}
              accion={<button type="button" className="pn-btn" onClick={() => { setErrGasto(""); setFormGasto(formGasto ? null : gastoVacio()); }}>{formGasto ? "Cancelar" : "+ Añadir gasto"}</button>}>
              {formGasto && (
                <form className="pn-form" onSubmit={guardarGasto}>
                  <label className="pn-form-ancho">Concepto<input type="text" required placeholder="Consultoría de ventas" value={formGasto.concepto} onChange={(ev) => setFormGasto({ ...formGasto, concepto: ev.target.value })} /></label>
                  <label>Categoría
                    <select value={formGasto.categoria} onChange={(ev) => { const c = CATEGORIAS_GASTO.find((x) => x[0] === ev.target.value); setFormGasto({ ...formGasto, categoria: ev.target.value, captacion: c ? c[1] : formGasto.captacion }); }}>
                      {CATEGORIAS_GASTO.map(([c]) => <option key={c}>{c}</option>)}
                    </select>
                  </label>
                  <label>Importe (€)<input type="text" inputMode="decimal" required placeholder="1500" value={formGasto.importe} onChange={(ev) => setFormGasto({ ...formGasto, importe: ev.target.value })} /></label>
                  <label>Tipo
                    <select value={formGasto.tipo} onChange={(ev) => setFormGasto({ ...formGasto, tipo: ev.target.value as "mensual" | "puntual" })}>
                      <option value="mensual">Cada mes</option><option value="puntual">Una sola vez</option>
                    </select>
                  </label>
                  {formGasto.tipo === "puntual"
                    ? <label>Fecha<input type="date" required value={formGasto.fecha} onChange={(ev) => setFormGasto({ ...formGasto, fecha: ev.target.value })} /></label>
                    : <>
                        <label>Desde<input type="date" required value={formGasto.desde} onChange={(ev) => setFormGasto({ ...formGasto, desde: ev.target.value })} /></label>
                        <label>Hasta (vacío si sigue)<input type="date" value={formGasto.hasta} onChange={(ev) => setFormGasto({ ...formGasto, hasta: ev.target.value })} /></label>
                      </>}
                  <label className="pn-form-check"><input type="checkbox" checked={formGasto.captacion} onChange={(ev) => setFormGasto({ ...formGasto, captacion: ev.target.checked })} /> Es gasto de captación (cuenta en el coste por agenda y por venta)</label>
                  {errGasto && <p className="pn-err pn-form-ancho" role="alert">{errGasto}</p>}
                  <div className="pn-form-ancho"><button type="submit" className="pn-btn" disabled={guardandoGasto}>{guardandoGasto ? "Guardando…" : formGasto.id ? "Guardar cambios" : "Añadir gasto"}</button></div>
                </form>
              )}
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Concepto</th><th>Categoría</th><th>Tipo</th><th className="r">Importe</th><th className="r">En este periodo</th><th>Captación</th><th></th></tr></thead>
                  <tbody>
                    <tr className="pn-fila-auto"><td>Meta Ads</td><td>Publicidad</td><td>automático</td><td className="r">—</td><td className="r">{eur(anuncios.gasto)}</td><td><span className="pn-pill tono-ok">sí</span></td><td className="pn-sub">se lee de Meta</td></tr>
                    {gastosPeriodo.lineas.map(({ g, imp }) => (
                      <tr key={g.id}>
                        <td>{g.concepto}</td><td>{g.categoria}</td>
                        <td>{g.tipo === "puntual" ? `puntual · ${dia(g.fecha || "")}` : `mensual · desde ${dia(g.desde || "")}${g.hasta ? ` hasta ${dia(g.hasta)}` : ""}`}</td>
                        <td className="r">{eur(g.importe)}{g.tipo === "mensual" ? "/mes" : ""}</td>
                        <td className="r">{eur(imp)}</td>
                        <td><button type="button" className={`pn-pill ${g.captacion ? "tono-ok" : "tono-neutro"} pn-pill-btn`} onClick={() => guardarGastoDirecto({ ...g, captacion: !g.captacion })} title="Cambiar">{g.captacion ? "sí" : "no"}</button></td>
                        <td className="pn-acc"><button type="button" className="pn-link" onClick={() => { setErrGasto(""); setFormGasto({ id: g.id, concepto: g.concepto, categoria: g.categoria, importe: String(g.importe), tipo: g.tipo, fecha: g.fecha || hoy, desde: g.desde || hoy, hasta: g.hasta || "", captacion: g.captacion }); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Editar</button> <button type="button" className="pn-link" onClick={() => { if (confirm(`¿Borrar «${g.concepto}»?`)) borrarGasto(g.id); }}>Borrar</button></td>
                      </tr>
                    ))}
                    {!gastos.length && <tr><td colSpan={7} className="pn-vacio">Añade aquí consultoría, marketing, setter, herramientas… para ver el coste real por agenda y por venta.</td></tr>}
                    <tr className="pn-total"><td colSpan={4}>Total del periodo</td><td className="r">{eur(gastoTotal)}</td><td colSpan={2} className="pn-sub">captación {eur(costeCaptacion)}</td></tr>
                  </tbody>
                </table>
              </div>
            </Seccion>
            {Object.keys(gastosPeriodo.porCat).length > 0 && (
              <Seccion titulo="Por categoría" sub={`Gasto ${nombrePeriodo}, incluido Meta Ads.`}>
                <div className="pn-perdidas">
                  {[["Meta Ads", { total: anuncios.gasto, captacion: anuncios.gasto }] as const, ...Object.entries(gastosPeriodo.porCat)].sort((a, b) => b[1].total - a[1].total).map(([c, v]) => (
                    <div key={c} className="pn-perd tono-neutro">
                      <span>{c}</span>
                      <div className="pn-perd-barra"><div style={{ width: `${(100 * v.total) / Math.max(1, gastoTotal)}%` }} /></div>
                      <b>{eur(v.total)}</b><small>{pct(ratio(v.total, gastoTotal))}</small>
                    </div>
                  ))}
                </div>
              </Seccion>
            )}
          </>
        )}

        {pestana === "ventas" && (
          <>
            <div className="pn-kpis">
              <Kpi destacado etiqueta="Agendas" valor={int(ventas.reservadas)} pie={`${int(ventas.proximas)} próximas · ${int(ventas.canceladas)} canceladas`} spark={sparkAgendas} />
              <Kpi destacado etiqueta="Show rate" valor={pct(ventas.show)} tono={tonoObjetivo(ventas.show, OBJETIVOS.vienen)} pie={`no-show ${pct(ventas.noshow)}`} />
              <Kpi destacado etiqueta="Tasa de cierre" valor={pct(ventas.cierre)} tono={tonoObjetivo(ventas.cierre, OBJETIVOS.compran)} pie={`${int(ventas.cerradas)} cerradas de ${int(ventas.cerradas + ventas.noCerradas)} decididas`} />
              <Kpi destacado etiqueta="Facturación" valor={eur(facturacionMostrada)} pie={`ventas nuevas · ticket medio ${eur(ticketMostrado)}`} />
              {cashMostrado != null && <Kpi destacado etiqueta="Cash collect" valor={eur(cashMostrado)} pie={`lo que ha entrado · ${eur(ventasPeriodo.cashAnteriores)} de cuotas de clientas anteriores`} spark={sparkVentas} />}
            </div>
            {(
              <Seccion titulo="Ventas registradas" sub={`Cobros de ${[conexiones.hotmart && "Hotmart", conexiones.stripe && "Stripe", conexiones.whop && "Whop", "ventas manuales"].filter(Boolean).join(", ")} ${nombrePeriodo}. Las que coinciden con una llamada (por correo o porque las uniste) la marcan sola como compra.`}
                accion={<button type="button" className="pn-btn" onClick={() => { setErrVenta(""); setFormVenta(formVenta ? null : vacio); }}>{formVenta ? "Cancelar" : "+ Añadir venta"}</button>}>
                {formVenta && (
                  <form className="pn-form" onSubmit={guardarVenta}>
                    <label>Fecha<input id="v-fecha" type="date" required value={formVenta.fecha} onChange={(ev) => setFormVenta({ ...formVenta, fecha: ev.target.value })} /></label>
                    <label>Lo que paga la clienta (€)<input id="v-importe" type="text" inputMode="decimal" required placeholder="1200" value={formVenta.importe} onChange={(ev) => setFormVenta({ ...formVenta, importe: ev.target.value })} /></label>
                    <label>Lo que te llega (€, opcional)<input id="v-neto" type="text" inputMode="decimal" placeholder={formVenta.importe ? String(Math.round(Number(String(formVenta.importe).replace(",", ".")) * (1 - ((comisiones[formVenta.metodo] ?? METODOS_COBRO.find((m) => m[0] === formVenta.metodo)?.[1] ?? 0) / 100)) * 100) / 100) : "si hay comisión"} value={formVenta.neto} onChange={(ev) => setFormVenta({ ...formVenta, neto: ev.target.value })} /></label>
                    <label>Cómo pagó
                      <select id="v-metodo" value={formVenta.metodo} onChange={(ev) => setFormVenta({ ...formVenta, metodo: ev.target.value })}>
                        {METODOS_COBRO.map(([m]) => <option key={m}>{m}</option>)}
                      </select>
                    </label>
                    <label className="pn-form-ancho">¿De qué llamada viene? (opcional)
                      <select id="v-llamada" value={formVenta.agendaId} onChange={(ev) => { const ag = datos.agendas.find((a) => a.id === ev.target.value); setFormVenta({ ...formVenta, agendaId: ev.target.value, nombre: ag?.nombre || formVenta.nombre, email: ag?.email || formVenta.email }); }}>
                        <option value="">— Sin llamada —</option>
                        {datos.agendas.filter((a) => a.estado !== "CANCELLED" && new Date(a.fecha).getTime() < Date.now()).sort((a, b) => (a.fecha < b.fecha ? 1 : -1)).slice(0, 80).map((a) => <option key={a.id} value={a.id}>{fechaHora(a.fecha)} · {a.nombre}{a.instagram ? ` (@${a.instagram})` : ""}</option>)}
                      </select>
                    </label>
                    <label>Nombre<input id="v-nombre" type="text" value={formVenta.nombre} onChange={(ev) => setFormVenta({ ...formVenta, nombre: ev.target.value })} /></label>
                    <label>Correo (opcional)<input id="v-email" type="email" value={formVenta.email} onChange={(ev) => setFormVenta({ ...formVenta, email: ev.target.value })} /></label>
                    <label>Producto (opcional)<input id="v-producto" type="text" placeholder="Programa Método RHS" value={formVenta.producto} onChange={(ev) => setFormVenta({ ...formVenta, producto: ev.target.value })} /></label>
                    <label className="pn-form-ancho">Nota (opcional)<input id="v-nota" type="text" value={formVenta.nota} onChange={(ev) => setFormVenta({ ...formVenta, nota: ev.target.value })} /></label>
                    {errVenta && <p className="pn-err pn-form-ancho" role="alert">{errVenta}</p>}
                    <div className="pn-form-ancho"><button type="submit" className="pn-btn" disabled={guardandoVenta}>{guardandoVenta ? "Guardando…" : "Guardar venta"}</button></div>
                  </form>
                )}
                <div className="pn-kpis">
                  <Kpi etiqueta="Facturación (ventas nuevas)" valor={eur(ventasPeriodo.facturacion)} pie={`${int(ventasPeriodo.nVentas)} ventas · ticket ${eur(ventasPeriodo.ticket)}`} />
                  <Kpi etiqueta="Cash collect (te llega)" valor={eur(ventasPeriodo.total)} pie={`cobrado ${eur(ventasPeriodo.bruto)} − comisiones ${eur(ventasPeriodo.comisionesPeriodo)} · ${eur(ventasPeriodo.cashAnteriores)} de cuotas anteriores`} />
                  <Kpi etiqueta="Pendiente de cobro" valor={eur(ventasPeriodo.pendiente)} tono={ventasPeriodo.pendiente > 0 ? "warn" : "ok"} pie="de las ventas nuevas del periodo" />
                  <Kpi etiqueta="Cobros" valor={int(ventasPeriodo.cobros)} pie={`${int(ventasPeriodo.n)} clientas pagaron · ${int(ventasPeriodo.deLlamada)} con llamada`} />
                </div>
                <h3 className="pn-h3">Ventas nuevas del periodo (facturación)</h3>
                <p className="pn-sub">Cada compra cuenta como venta, también si la clienta ya había comprado antes. Las ventas a plazos se valoran por el precio del programa que encaja con la cuota (estimado); si no es así, escribe el valor real y lo pendiente se recalcula. El cash collect puede superar a la facturación en un mes en el que entran muchas cuotas de ventas de meses anteriores.</p>
                <p className="pn-cuadre">Facturación (lo vendido) {eur(ventasPeriodo.facturacion)} = {eur(ventasPeriodo.brutoNuevas)} ya pagados por las clientas + {eur(ventasPeriodo.pendiente)} pendientes · Cash collect (lo que te llega) {eur(ventasPeriodo.total)} = {eur(ventasPeriodo.bruto)} cobrados − {eur(ventasPeriodo.comisionesPeriodo)} de comisiones (incluye {eur(ventasPeriodo.cashAnteriores)} de cuotas de ventas anteriores)</p>
                <div className="pn-tablewrap">
                  <table className="pn-table">
                    <thead><tr><th>Fecha de la venta</th><th>Clienta</th><th>Producto</th><th className="r">Cobros</th><th className="r">Pagado</th><th className="r">Te llega</th><th className="r">Valor de la venta (€)</th><th className="r">Pendiente</th><th></th></tr></thead>
                    <tbody>
                      {ventasPeriodo.nuevas.map((c) => (
                        <tr key={c.clave}>
                          <td>{dia(c.primero)}</td><td>{c.nombre || c.email || "—"}</td><td>{c.producto || "—"}</td>
                          <td className="r">{int(c.cobros.length)}</td><td className="r">{eur(c.cobrado)}</td><td className="r">{eur(c.netoCobrado)}</td>
                          <td className="r">
                            <input className="pn-importe" type="number" min={0} step={1} inputMode="numeric" aria-label={`Valor de la venta de ${c.nombre || c.email}`}
                              key={`${c.clave}-${c.valor}`} defaultValue={Math.round(c.valor)}
                              onBlur={(ev) => { const raw = ev.target.value; const v = raw === "" ? null : Math.max(0, Number(raw)); if (v === null || v !== Math.round(c.valor)) guardarValor(c.clave, v); }} />
                            <small className="pn-fuente">{c.fuente === "tú" ? "puesto por ti" : c.fuente === "llamada" ? "de la llamada" : c.fuente === "cobrado" ? "lo cobrado" : c.fuente}</small>
                          </td>
                          <td className="r">{c.pendiente > 0 ? <span className="pn-pill tono-warn">{eur(c.pendiente)}</span> : "—"}</td>
                          <td><button type="button" className="pn-link" onClick={() => {
                            if (!confirm(`¿Quitar de la contabilidad la venta de ${c.nombre || c.email || "esta clienta"} (${c.cobros.length} cobro${c.cobros.length > 1 ? "s" : ""}, ${eur(c.cobrado)})? Los cobros de Hotmart, Stripe o Whop se pueden recuperar; los manuales se borran.`)) return;
                            c.cobros.forEach((v) => { if (v.fuente === "manual") borrarVenta(v.id); else excluirVenta(v, true); });
                          }}>Quitar</button></td>
                        </tr>
                      ))}
                      {ventasPeriodo.sinCobro.map((x) => (
                        <tr key={x.id}><td>{dia(x.fecha)}</td><td>{x.nombre || "—"}</td><td>venta marcada en la llamada</td><td className="r">0</td><td className="r">0 €</td><td className="r">0 €</td><td className="r">{eur(x.valor)}</td><td className="r"><span className="pn-pill tono-warn">{eur(x.valor)}</span></td><td className="pn-sub">se quita desmarcando la llamada</td></tr>
                      ))}
                      {!ventasPeriodo.nuevas.length && !ventasPeriodo.sinCobro.length && <tr><td colSpan={9} className="pn-vacio">No hay ventas nuevas en este periodo.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <h3 className="pn-h3">Cobros del periodo (cash collect)</h3>
                {errVenta && !formVenta && <p className="pn-err" role="alert">{errVenta}</p>}
                <div className="pn-tablewrap">
                  <table className="pn-table">
                    <thead><tr><th>Fecha</th><th>Producto</th><th>Compradora</th><th className="r">Pagado</th><th className="r">Comisión</th><th className="r">Te llega</th><th>Origen</th><th>Tuvo llamada</th><th></th></tr></thead>
                    <tbody>
                      {ventasPeriodo.lista.length ? ventasPeriodo.lista.map((v) => (
                        <tr key={v.id}>
                          <td>{v.fuente === "manual" ? dia(v.fecha) : fechaHora(v.fecha)}</td><td className="pn-texto" title={v.nota || ""}>{v.producto || "—"}</td><td>{v.nombre || v.email || "—"}</td>
                          <td className="r">{v.moneda && v.moneda !== "EUR" ? `${Math.round(v.importe).toLocaleString("es-ES")} ${v.moneda}` : eur2(v.importe)}</td>
                          <td className="r pn-sub" title={typeof v.neto === "number" ? "comisión real" : `estimada: ${pctComision(v)} %`}>{v.importe - netoDe(v) > 0 ? `−${eur2(v.importe - netoDe(v))}` : "0 €"}{typeof v.neto !== "number" && v.importe - netoDe(v) > 0 ? " *" : ""}</td>
                          <td className="r">{v.fuente === "manual"
                            ? <input className="pn-importe" type="number" min={0} step={0.01} inputMode="decimal" aria-label={`Lo que te llega de ${v.nombre || "esta venta"}`}
                                key={`${v.id}-${v.neto ?? "x"}-${netoDe(v)}`} defaultValue={netoDe(v)} title="Lo que te llega de verdad (escríbelo si hubo comisión)"
                                onBlur={(ev) => { const raw = ev.target.value; const n = raw === "" ? null : Number(raw); if (n === null || Math.abs(n - netoDe(v)) > 0.004) corregirManual(v.id, { neto: n }); }} />
                            : <b>{eur2(netoDe(v))}</b>}</td>
                          <td>{v.fuente === "manual"
                            ? <select className="pn-metodo" value={v.metodo || "Transferencia"} aria-label="Método de cobro" onChange={(ev) => corregirManual(v.id, { metodo: ev.target.value })}>{METODOS_COBRO.map(([m]) => <option key={m}>{m}</option>)}</select>
                            : <span className="pn-pill tono-neutro">{nombreFuente(v.fuente)}</span>}</td>
                          <td>{ventasPeriodo.conLlamada(v) ? <span className="pn-pill tono-ok">sí</span> : "—"}</td>
                          <td className="pn-acc">{v.fuente === "manual"
                            ? <button type="button" className="pn-link" onClick={() => { if (confirm(`¿Borrar la venta manual de ${v.nombre || v.email || "esta clienta"} (${eur(v.importe)})?`)) borrarVenta(v.id); }}>Borrar</button>
                            : <button type="button" className="pn-link" onClick={() => { if (confirm(`¿Quitar de la contabilidad este cobro de ${nombreFuente(v.fuente)} (${v.nombre || v.email || "—"}, ${eur(v.importe)})? Podrás recuperarlo abajo.`)) excluirVenta(v, true); }}>Quitar</button>}</td>
                        </tr>
                      )) : <tr><td colSpan={9} className="pn-vacio">No hay ventas cobradas en este periodo.</td></tr>}
                    </tbody>
                  </table>
                </div>
                <p className="pn-sub">«Pagado» es lo que pagó la clienta (cuenta en la facturación); «Te llega» es lo que recibes tras la comisión (cuenta en el cash collect). Stripe, Hotmart y Whop dan la comisión exacta de cada cobro; las marcadas con * son estimadas con el % de abajo.</p>
                <details className="pn-ayuda">
                  <summary>Comisiones por método de cobro (%)</summary>
                  <p className="pn-sub">Se usan solo cuando el cobro no trae la comisión exacta ni apuntaste lo que te llega. Para Sequra pon el % que te descuentan.</p>
                  <div className="pn-comis">
                    {[...METODOS_COBRO.map((m) => m[0]), "hotmart", "stripe", "whop"].map((k) => (
                      <label key={k}>{k === "hotmart" || k === "stripe" || k === "whop" ? `${nombreFuente(k)} (si no da la comisión)` : k}
                        <input type="number" min={0} max={60} step={0.1} inputMode="decimal" defaultValue={comisiones[k] ?? (METODOS_COBRO.find((m) => m[0] === k)?.[1] ?? 0)}
                          onBlur={async (ev) => {
                            const val = Number(ev.target.value); if (!Number.isFinite(val)) return;
                            const nuevo = { ...comisiones, [k]: val }; setComisiones(nuevo);
                            await fetch("/api/panel/comisiones", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(nuevo) }).catch(() => null);
                          }} /> %
                      </label>
                    ))}
                  </div>
                </details>
                {ventasExcluidasLista.length > 0 && (
                  <details className="pn-ayuda">
                    <summary>Cobros quitados de la contabilidad ({ventasExcluidasLista.length})</summary>
                    <p className="pn-sub">No cuentan en la facturación, el cash collect, el ticket ni el coste por venta. Siguen existiendo en Hotmart, Stripe o Whop; aquí solo se ignoran.</p>
                    <div className="pn-tablewrap">
                      <table className="pn-table">
                        <thead><tr><th>Fecha</th><th>Producto</th><th>Compradora</th><th className="r">Importe</th><th>Origen</th><th></th></tr></thead>
                        <tbody>
                          {ventasExcluidasLista.map((v) => (
                            <tr key={v.id}>
                              <td>{fechaHora(v.fecha)}</td><td>{v.producto || "—"}</td><td>{v.nombre || v.email || "—"}</td><td className="r">{eur(v.importe)}</td>
                              <td><span className="pn-pill tono-neutro">{nombreFuente(v.fuente)}</span></td>
                              <td><button type="button" className="pn-link" onClick={() => excluirVenta(v, false)}>Recuperar</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                )}
              </Seccion>
            )}
            <div className="pn-dos">
              <Seccion titulo="Resultado de las llamadas" sub="Llamadas ya pasadas del periodo.">
                <Donut
                  centro={pct(ventas.cierre)} sub="cierre"
                  partes={[
                    { etiqueta: "Cerradas", valor: ventas.cerradas, color: "#2f8f5b" },
                    { etiqueta: "No cerradas", valor: ventas.noCerradas, color: "#d06a4f" },
                    { etiqueta: "No vinieron", valor: ventas.noVinieron, color: "#c9c3b6" },
                    { etiqueta: "Sin marcar", valor: ventas.sinMarcar + ventas.ventaSinMarcar, color: "#efe9da" },
                  ]}
                />
              </Seccion>
              <Seccion titulo="Llamadas por semana">
                <Barras
                  filas={semanas}
                  series={[{ clave: "cerradas", nombre: "Cerradas", color: "#2f8f5b" }, { clave: "nocerradas", nombre: "No cerradas", color: "#d06a4f" }, { clave: "novino", nombre: "No vinieron", color: "#c9c3b6" }, { clave: "pendiente", nombre: "Sin marcar", color: "#efe9da" }]}
                  etiqueta={(x) => `sem. ${dia(x)}`} vacio="Todavía no hay llamadas pasadas en este periodo." alto={160}
                />
              </Seccion>
            </div>
            <Seccion titulo="Por qué compran y por qué no" sub={`Llamadas ${nombrePeriodo} con resultado marcado. El motivo se elige en la tabla «Marca cada llamada» (debajo) o en la Agenda.`}>
              <div className="pn-kpis pn-kpis-4">
                <Kpi destacado etiqueta="No cualificaban" valor={pct(ratio(noCualifican.length, vinieronMarcadas.length))} tono={!vinieronMarcadas.length ? "neutro" : noCualifican.length / vinieronMarcadas.length > 0.25 ? "bad" : noCualifican.length / vinieronMarcadas.length > 0.1 ? "warn" : "ok"} pie={`${int(noCualifican.length)} de ${int(vinieronMarcadas.length)} llamadas que se hicieron`} />
                <Kpi etiqueta="Sin motivo marcado" valor={int(llamadasConResultado.filter((l) => !resultados[l.id]?.motivo).length)} pie="márcalo para que el análisis sea fiable" tono={llamadasConResultado.some((l) => !resultados[l.id]?.motivo) ? "warn" : "ok"} />
              </div>
              <div className="pn-motivos">
                {([["Por qué no compraron", motNoCompra, "bad"], ["Por qué compraron", motCompra, "ok"], ["Por qué no vinieron", motNoVino, "warn"]] as const).map(([t, lista, tono]) => (
                  <div key={t} className="pn-motivos-col">
                    <h4>{t}</h4>
                    {lista.length ? lista.map(([k, v]) => (
                      <FilaBarra key={k} etiqueta={k} valor={v} max={Math.max(1, ...lista.map((x) => x[1]))} tono={k === "Sin motivo" ? "neutro" : k.startsWith("No cualifica") ? "bad" : tono} derecha={int(v)} />
                    )) : <p className="pn-vacio">Nada todavía.</p>}
                  </div>
                ))}
              </div>
              {vinieronMarcadas.length > 0 && (
                <>
                  <h3 className="pn-h3">De dónde vienen las llamadas que no cualifican</h3>
                  <div className="pn-motivos">
                    {([["Por cómo entraron", cualPorOrigen], ["Por quién la agendó", cualPorSetter]] as const).map(([t, lista]) => (
                      <div key={t} className="pn-motivos-col">
                        <h4>{t}</h4>
                        {lista.map((x) => <FilaBarra key={x.k} etiqueta={x.k} valor={x.noCualifica} max={Math.max(1, ...lista.map((y) => y.llamadas))} tono={x.noCualifica / x.llamadas > 0.25 ? "bad" : "neutro"} derecha={`${int(x.noCualifica)} de ${int(x.llamadas)} no cualifican`} sub={`${int(x.compran)} compraron`} />)}
                      </div>
                    ))}
                  </div>
                </>
              )}
              {noCualifican.length > 0 && (
                <details className="pn-ayuda">
                  <summary>Llamadas que no cualificaban ({noCualifican.length})</summary>
                  <ul className="pn-fun-lista">
                    {noCualifican.map((l) => { const r = recDe(l.contacto); return (
                      <li key={l.id}><b>{l.nombre || "Sin nombre"}</b> {l.instagram && igLink(l.instagram)} <span className="pn-sub">· {fechaHora(l.fecha)} · {origenDe(l.contacto)}{r?.tema ? ` · ${r.tema}` : ""} · {l.setter === "sí" ? "la agendó el setter" : "reservó por su cuenta"}</span>
                        <q>{resultados[l.id]?.motivo}{resultados[l.id]?.nota ? ` — ${resultados[l.id]?.nota}` : ""}</q></li>
                    ); })}
                  </ul>
                  <p className="pn-sub">Si se repite el motivo (por ejemplo «no puede pagarlo»), el setter debería filtrarlo antes de dar la llamada: añadir esa pregunta de cualificación en la conversación.</p>
                </details>
              )}
            </Seccion>
            <Seccion titulo="Marca cada llamada" sub={hayVentasAuto ? "Las compras de Hotmart/Stripe/Whop con el mismo correo se marcan solas (etiqueta auto). Lo que marques aquí manda." : "Si en GoHighLevel la marcaste como presentada o no, ya aparece marcada. Lo que marques en «¿Vino?» se guarda solo en el panel."} accion={pendientes > 0 ? <span className="pn-badge pn-badge-g">{pendientes} pendientes</span> : undefined}>
              {error && <p className="pn-err" role="alert">{error}</p>}
              <div className="pn-tablewrap">
                <table className="pn-table">
                  <thead><tr><th>Fecha</th><th>Nombre</th><th>Instagram</th><th>¿Vino?</th><th>¿Compró?</th><th>Importe (€)</th><th>Motivo</th></tr></thead>
                  <tbody>
                    {pasadas.length ? pasadas.map((l) => (
                      <tr key={l.id} className={!l.asistio || (l.asistio === "si" && !l.vendido) ? "is-pend" : ""}>
                        <td>{fechaHora(l.fecha)}</td><td>{l.nombre || "—"}{l.auto && <span className="pn-pill tono-ok pn-auto">auto</span>}</td><td>{l.instagram ? `@${l.instagram}` : "—"}</td>
                        <td><SiNo valor={l.asistio} etiqueta={`¿Vino ${l.nombre}?`} onCambio={(v) => marcar(l.id, { asistio: v })} /></td>
                        <td><SiNo valor={l.vendido} etiqueta={`¿Compró ${l.nombre}?`} desactivado={l.asistio !== "si"} onCambio={(v) => marcar(l.id, { asistio: "si", vendido: v })} /></td>
                        <td>
                          <input className="pn-importe" type="number" min={0} step={1} inputMode="numeric" placeholder="€" aria-label={`Importe de ${l.nombre}`}
                            key={`${l.id}-${l.importe ?? ""}`} defaultValue={l.importe ?? ""} disabled={l.vendido !== "si"}
                            onBlur={(ev) => { const v = ev.target.value === "" ? null : Math.max(0, Number(ev.target.value)); if (v !== l.importe) marcar(l.id, { asistio: "si", vendido: "si", importe: Number.isFinite(v as number) ? v : null }); }} />
                        </td>
                        <td className="pn-motivo-celda">
                          {motivosPara(l) ? (
                            <>
                              <select className={`pn-motivo${resultados[l.id]?.motivo ? "" : " is-vacio"}`} value={resultados[l.id]?.motivo || ""} aria-label={`Motivo de ${l.nombre}`} onChange={(ev) => marcar(l.id, { motivo: ev.target.value || undefined })}>
                                <option value="">{l.vendido === "si" ? "¿Por qué compró?" : l.vendido === "no" ? "¿Por qué no compró?" : "¿Por qué no vino?"}</option>
                                {motivosPara(l)!.map((m) => <option key={m}>{m}</option>)}
                              </select>
                              <input className="pn-nota" type="text" placeholder="Nota (opcional)" aria-label={`Nota de ${l.nombre}`} key={`${l.id}-${resultados[l.id]?.nota || ""}`} defaultValue={resultados[l.id]?.nota || ""}
                                onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== (resultados[l.id]?.nota || "")) marcar(l.id, { nota: v || undefined }); }} />
                            </>
                          ) : <span className="pn-sub">marca antes si vino y si compró</span>}
                        </td>
                      </tr>
                    )) : <tr><td colSpan={7} className="pn-vacio">No hay llamadas pasadas en este periodo.</td></tr>}
                  </tbody>
                </table>
              </div>
            </Seccion>
            <Seccion titulo="Próximas llamadas">
              <div className="pn-proximas">
                {proximas.length ? proximas.map((l) => (
                  <div key={l.id} className="pn-prox">
                    <span className="pn-prox-fecha">{fechaHora(l.fecha)}</span>
                    <b>{l.nombre || "—"}</b>
                    <span>{l.instagram ? `@${l.instagram}` : l.telefono || "—"}</span>
                    {l.setter === "sí" && <span className="pn-pill tono-neutro">setter</span>}
                  </div>
                )) : <p className="pn-vacio">No hay llamadas programadas.</p>}
              </div>
            </Seccion>
          </>
        )}

        {pestana === "contenido" && (
          <Seccion titulo="Publicaciones" sub={hayIg ? "Estadísticas de Instagram de cada publicación (desde que se publicó) y cuánta gente entra a hablar con el setter por ella y hasta dónde llega." : "Me gusta, comentarios y cuánta gente entra comentando cada publicación y hasta dónde llega."}
            accion={hayIg ? (
              <div className="pn-chips" role="group" aria-label="Ordenar publicaciones">
                {([["fecha", "Recientes"], ["views", "Más vistas"], ["follows", "Más seguidores"], ["entran", "Más conversaciones"]] as const).map(([k, n]) => (
                  <button key={k} type="button" aria-pressed={ordenPosts === k} onClick={() => setOrdenPosts(k)}>{n}</button>
                ))}
              </div>
            ) : undefined}>
            <div className="pn-posts">
              {postsOrdenados.length ? postsOrdenados.map((p) => (
                <article key={p.codigo} className="pn-post">
                  <div className="pn-post-top"><span className="pn-pill tono-neutro">{p.tipo}</span><span className="pn-sub">{dia(p.fecha)}</span></div>
                  <p className="pn-post-txt">{/^https:\/\//.test(p.enlace) ? <a href={p.enlace} target="_blank" rel="noopener noreferrer">{p.texto || "Ver publicación"}</a> : p.texto}</p>
                  <div className="pn-post-bar"><div style={{ width: `${(100 * medidaPost(p)) / maxLikes}%` }} /></div>
                  {Object.keys(p.ig).length > 0 && (
                    <div className="pn-post-ig">
                      <span><b>{int(p.ig.views)}</b> visualiz.</span><span><b>{int(p.ig.reach)}</b> alcance</span>
                      <span className="is-dest"><b>{int(p.ig.follows)}</b> seguidores</span><span><b>{int(p.ig.saved)}</b> guardados</span>
                      <span><b>{int(p.ig.shares)}</b> compartidos</span><span><b>{int(p.ig.profile_visits)}</b> visitas perfil</span>
                    </div>
                  )}
                  <div className="pn-post-nums">
                    <span><b>{int(p.likes)}</b> me gusta</span><span><b>{int(p.comentarios)}</b> coment.</span>
                    <span><b>{int(p.entran)}</b> entran</span><span><b>{int(p.final)}</b> al final</span><span><b>{int(p.agendan)}</b> agendan</span>
                  </div>
                </article>
              )) : <p className="pn-vacio">Sin publicaciones todavía.</p>}
            </div>
          </Seccion>
        )}

        {pestana === "ofertas" && (() => {
          const cuenta = { lanzar: 0, esperar: 0, no: 0, sin: 0 };
          filasSemana.forEach((o) => { const p = puntosOferta(o); if (!o.c.some(Boolean)) cuenta.sin++; else if (p >= 4) cuenta.lanzar++; else if (p >= 2) cuenta.esperar++; else cuenta.no++; });
          const porCopiar = filasSemanaAnterior.filter((f) => f.clienta.trim() && !filasSemana.some((x) => x.clienta.trim().toLowerCase() === f.clienta.trim().toLowerCase())).length;
          const esEsta = ofSemana === lunesDe(hoy);
          return (
            <>
              <div className="pn-sem-nav">
                <button type="button" className="pn-btn pn-btn-sec" onClick={() => setOfSemana(sumarDias(ofSemana, -7))} aria-label="Semana anterior">←</button>
                <div><b>{esEsta ? "Esta semana" : ofSemana === sumarDias(lunesDe(hoy), -7) ? "La semana pasada" : `Semana del ${dia(ofSemana)}`}</b><small>{dia(ofSemana)} – {dia(sumarDias(ofSemana, 6))}</small></div>
                <button type="button" className="pn-btn pn-btn-sec" onClick={() => setOfSemana(sumarDias(ofSemana, 7))} aria-label="Semana siguiente">→</button>
                {!esEsta && <button type="button" className="pn-link" onClick={() => setOfSemana(lunesDe(hoy))}>Volver a esta semana</button>}
              </div>
              <div className="pn-kpis">
                <Kpi destacado etiqueta="Clientas evaluadas" valor={`${int(filasSemana.length - cuenta.sin)} / ${int(filasSemana.length)}`} pie={cuenta.sin ? `faltan ${cuenta.sin} por puntuar esta semana` : "todas puntuadas esta semana"} tono={cuenta.sin ? "warn" : "ok"} />
                <Kpi etiqueta="🔥 Lanzar oferta" valor={int(cuenta.lanzar)} pie="4 a 6 puntos" tono={cuenta.lanzar ? "ok" : "neutro"} />
                <Kpi etiqueta="Esperar / reforzar" valor={int(cuenta.esperar)} pie="2 a 3 puntos: celebra un logro pequeño" tono={cuenta.esperar ? "warn" : "neutro"} />
                <Kpi etiqueta="No lanzar todavía" valor={int(cuenta.no)} pie="0 a 1 puntos" />
              </div>
              <Seccion titulo="Tracker de upsell — Clientas calientes" sub="Revísalo cada semana, justo antes de lanzar tu oferta. Una fila por clienta; los puntos y el estado se calculan solos."
                accion={<div className="pn-of-acc">
                  {porCopiar > 0 && <button type="button" className="pn-btn pn-btn-sec" onClick={copiarSemanaAnterior}>Copiar {porCopiar} clientas de la semana anterior</button>}
                  <button type="button" className="pn-btn" onClick={anadirClienta}>+ Añadir clienta</button>
                </div>}>
                {errOferta && <p className="pn-err" role="alert">{errOferta}</p>}
                <datalist id="pn-clientas">{nombresClientas.map((n) => <option key={n} value={n} />)}</datalist>
                {/* Móvil: una tarjeta por clienta */}
                <div className="pn-of-tarjetas">
                  {filasSemana.length ? filasSemana.map((o) => {
                    const p = puntosOferta(o); const [txt, tono]: [string, Tono] = o.c.some(Boolean) ? estadoOferta(p) : ["Sin puntuar", "neutro"];
                    return (
                      <article key={o.id} className={`pn-of-tarjeta tono-${tono}`}>
                        <div className="pn-of-tarjeta-top">
                          <input className="pn-of-nombre" type="text" list="pn-clientas" placeholder="Nombre de la clienta" aria-label="Clienta" key={`m-${o.id}-${o.clienta}`} defaultValue={o.clienta} readOnly={o.virtual}
                            onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== o.clienta) cambiarOferta(o.id, { clienta: v }); }} />
                          {!o.virtual && <button type="button" className="pn-link pn-of-borrar" aria-label={`Borrar ${o.clienta}`} onClick={() => borrarOferta(o)}>✕</button>}
                        </div>
                        <div className="pn-of-estado"><b>{p} puntos</b><span className={`pn-pill tono-${tono}`}>{txt}</span>
                          <input className="pn-of-fecha" type="date" aria-label={`Fecha de ${o.clienta}`} value={o.fecha} onChange={(ev) => ev.target.value && cambiarOferta(o.id, { fecha: ev.target.value })} /></div>
                        <div className="pn-of-crits">
                          {CRITERIOS_OFERTA.map(([t], i) => (
                            <div key={t}><span>{t}</span><SiNo valor={o.c[i] || ""} etiqueta={`${t} · ${o.clienta}`} onCambio={(v) => cambiarOferta(o.id, { c: o.c.map((x, j) => (j === i ? v : x)) })} /></div>
                          ))}
                        </div>
                        <input className="pn-nota" type="text" placeholder="Notas" aria-label={`Notas de ${o.clienta}`} key={`m-${o.id}-${o.notas || ""}`} defaultValue={o.notas || ""}
                          onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== (o.notas || "")) cambiarOferta(o.id, { notas: v }); }} />
                        {o.autor && <small className="pn-of-autor">Última edición: {o.autor}</small>}
                      </article>
                    );
                  }) : <p className="pn-vacio">Aún no hay clientas en esta semana.</p>}
                </div>
                <div className="pn-tablewrap pn-of-tablawrap">
                  <table className="pn-table pn-of-tabla">
                    <thead><tr>
                      <th className="pn-of-fija">Clienta</th><th>Puntos</th><th>Estado</th>
                      {CRITERIOS_OFERTA.map(([t, d]) => <th key={t} title={d} className="pn-of-crit">{t}</th>)}
                      <th>Notas</th><th>Fecha</th><th><span className="pn-vh">Borrar</span></th>
                    </tr></thead>
                    <tbody>
                      {filasSemana.length ? filasSemana.map((o) => {
                        const p = puntosOferta(o); const [txt, tono]: [string, Tono] = o.c.some(Boolean) ? estadoOferta(p) : ["Sin puntuar", "neutro"];
                        return (
                          <tr key={o.id}>
                            <td className="pn-of-fija">{o.virtual || activas.some((n) => n.toLowerCase() === o.clienta.trim().toLowerCase()) ? <b className="pn-of-nombre-txt">{o.clienta}</b> : (
                              <input className="pn-of-nombre" type="text" list="pn-clientas" placeholder="Nombre" aria-label="Clienta" key={`${o.id}-${o.clienta}`} defaultValue={o.clienta}
                                onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== o.clienta) cambiarOferta(o.id, { clienta: v }); }} />)}</td>
                            <td className="pn-of-puntos">{p}</td>
                            <td><span className={`pn-pill tono-${tono}`}>{txt}</span></td>
                            {CRITERIOS_OFERTA.map(([t], i) => (
                              <td key={t}><SiNo valor={o.c[i] || ""} etiqueta={`${t} · ${o.clienta}`} onCambio={(v) => cambiarOferta(o.id, { c: o.c.map((x, j) => (j === i ? v : x)) })} /></td>
                            ))}
                            <td><input className="pn-nota" type="text" placeholder="Notas" aria-label={`Notas de ${o.clienta}`} key={`${o.id}-${o.notas || ""}`} defaultValue={o.notas || ""}
                              onBlur={(ev) => { const v = ev.target.value.trim(); if (v !== (o.notas || "")) cambiarOferta(o.id, { notas: v }); }} />
                              {o.autor && <small className="pn-of-autor">{o.autor}</small>}</td>
                            <td><input className="pn-of-fecha" type="date" aria-label={`Fecha de ${o.clienta}`} value={o.fecha} onChange={(ev) => ev.target.value && cambiarOferta(o.id, { fecha: ev.target.value })} /></td>
                            <td>{!o.virtual && <button type="button" className="pn-link pn-of-borrar" aria-label={`Borrar ${o.clienta}`} onClick={() => borrarOferta(o)}>✕</button>}</td>
                          </tr>
                        );
                      }) : <tr><td colSpan={12} className="pn-vacio">Aún no hay clientas en esta semana. Pulsa «+ Añadir clienta»{porCopiar ? " o copia las de la semana anterior" : ""}.</td></tr>}
                    </tbody>
                  </table>
                </div>
              </Seccion>
              <Seccion titulo={`Clientas activas (${activas.length})`} sub="Salen solas cada semana en el tracker. Cuando una clienta entre o se vaya, actualiza la lista."
                accion={!editandoActivas ? <button type="button" className="pn-btn pn-btn-sec" onClick={() => { setTxtActivas(activas.join("\n")); setEditandoActivas(true); setMsgActivas(""); }}>Editar lista</button> : undefined}>
                {editandoActivas ? (
                  <div className="pn-activas-edit">
                    <label htmlFor="pn-activas">Una clienta por línea (puedes pegar la lista entera)</label>
                    <textarea id="pn-activas" rows={14} value={txtActivas} onChange={(ev) => setTxtActivas(ev.target.value)} />
                    <div><button type="button" className="pn-btn" onClick={guardarActivas}>Guardar lista</button><button type="button" className="pn-link" onClick={() => setEditandoActivas(false)}>Cancelar</button></div>
                  </div>
                ) : activas.length ? <ul className="pn-activas">{activas.map((n) => <li key={n}>{n}</li>)}</ul> : <p className="pn-sub">Aún no hay clientas activas. Pulsa «Editar lista» y pega sus nombres.</p>}
                {msgActivas && <p className="pn-sub" role="status">{msgActivas}</p>}
              </Seccion>
              <Seccion titulo="Cómo usarlo" sub="Lanza el upsell solo a las clientas marcadas como «Lanzar oferta» esa semana.">
                <ol className="pn-of-pasos">
                  <li>Cada semana salen solas las clientas activas; si hace falta otra, pulsa «+ Añadir clienta».</li>
                  <li>Marca Sí o No en cada uno de los 6 criterios.</li>
                  <li>Los puntos suman los Sí (0 a 6) y el estado te dice si está lista: 4 o más = lanzar oferta.</li>
                </ol>
                <dl className="pn-of-criterios">
                  {CRITERIOS_OFERTA.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}
                </dl>
                <p className="pn-sub"><b>Umbral:</b> 4-6 puntos, lanzar. 2-3 puntos, esperar y reforzar (por ejemplo, celebrar un logro pequeño). 0-1 puntos, no lanzar todavía.</p>
              </Seccion>
            </>
          );
        })()}

        {pestana === "equipo" && esAdmin && (
          <>
            {errEquipo && <p className="pn-err" role="alert">{errEquipo}</p>}
            {claveMostrada && (
              <div className="pn-clave" role="status">
                <p>Contraseña de <b>{claveMostrada.email}</b> (cópiala ahora: no se vuelve a mostrar):</p>
                <code>{claveMostrada.clave}</code>
                <div>
                  <button type="button" className="pn-btn" onClick={() => copiar("clave", `Panel de Fit con Damián\nhttps://fitcondamian.com/panel-fcd\nCorreo: ${claveMostrada.email}\nContraseña: ${claveMostrada.clave}`)}>{copiado === "clave" ? "Copiado ✓" : "Copiar acceso para enviárselo"}</button>
                  <button type="button" className="pn-link" onClick={() => setClaveMostrada(null)}>Ya la he copiado</button>
                </div>
              </div>
            )}
            <Seccion titulo="Dar acceso a alguien del equipo" sub="Entrará en fitcondamian.com/panel-fcd con su correo y su contraseña, y solo verá las partes que marques.">
              <form className="pn-form" onSubmit={async (ev) => { ev.preventDefault(); if (await guardarMiembro({ ...nuevoMiembro })) setNuevoMiembro({ nombre: "", email: "", areas: ["ofertas"] }); }}>
                <label>Nombre<input type="text" required value={nuevoMiembro.nombre} onChange={(ev) => setNuevoMiembro({ ...nuevoMiembro, nombre: ev.target.value })} /></label>
                <label>Correo<input type="email" required value={nuevoMiembro.email} onChange={(ev) => setNuevoMiembro({ ...nuevoMiembro, email: ev.target.value })} /></label>
                <fieldset className="pn-form-ancho pn-areas">
                  <legend>Qué puede ver y rellenar</legend>
                  {AREAS.map((a) => (
                    <label key={a.k} className="pn-area"><input type="checkbox" checked={nuevoMiembro.areas.includes(a.k)} onChange={(ev) => setNuevoMiembro({ ...nuevoMiembro, areas: ev.target.checked ? [...nuevoMiembro.areas, a.k] : nuevoMiembro.areas.filter((x) => x !== a.k) })} />
                      <span><b>{a.n}</b>{a.datos && <em> · ve datos del negocio</em>}<small>{a.ayuda}</small></span></label>
                  ))}
                </fieldset>
                <div className="pn-form-ancho"><button type="submit" className="pn-btn" disabled={!nuevoMiembro.areas.length}>Crear acceso</button></div>
              </form>
              <p className="pn-sub">Si marcas cualquier parte con «ve datos del negocio», esa persona recibe los datos completos del panel (aunque solo vea esas pestañas). Para que solo rellene, deja únicamente Ofertas clientas, Agenda o Llamadas y ventas.</p>
            </Seccion>
            <Seccion titulo="Personas con acceso" sub="Al cambiar las áreas o quitar el acceso, su sesión se cierra al momento.">
              {equipo === null ? <p className="pn-sub">Cargando…</p> : equipo.length ? (
                <div className="pn-equipo">
                  {equipo.map((m) => (
                    <article key={m.email} className={`pn-miembro${m.activo ? "" : " is-off"}`}>
                      <header><div><b>{m.nombre || m.email}</b><small>{m.email} · {m.ultimoAcceso ? `entró ${hace(m.ultimoAcceso)}` : "aún no ha entrado"}</small></div>
                        <span className={`pn-pill tono-${m.activo ? "ok" : "neutro"}`}>{m.activo ? "Activo" : "Pausado"}</span></header>
                      <div className="pn-areas-mini">
                        {AREAS.map((a) => (
                          <label key={a.k}><input type="checkbox" checked={m.areas.includes(a.k)} onChange={(ev) => guardarMiembro({ email: m.email, areas: ev.target.checked ? [...m.areas, a.k] : m.areas.filter((x) => x !== a.k) })} />{a.n}</label>
                        ))}
                      </div>
                      <footer>
                        <button type="button" className="pn-link" onClick={() => guardarMiembro({ email: m.email, activo: !m.activo })}>{m.activo ? "Pausar acceso" : "Reactivar"}</button>
                        <button type="button" className="pn-link" onClick={() => guardarMiembro({ email: m.email, nuevaClave: true })}>Nueva contraseña</button>
                        <button type="button" className="pn-link pn-peligro" onClick={() => borrarMiembro(m)}>Quitar acceso</button>
                      </footer>
                    </article>
                  ))}
                </div>
              ) : <p className="pn-sub">Todavía no has dado acceso a nadie.</p>}
            </Seccion>
          </>
        )}

        {pestana === "fuentes" && (
          <>
            <Seccion titulo="Origen de las conversaciones del setter" sub={`${nombrePeriodo.charAt(0).toUpperCase() + nombrePeriodo.slice(1)}, según los mensajes de Instagram.`}>
              <div className="pn-perdidas">
                {origenesPeriodo.length ? origenesPeriodo.map((o) => (
                  <div key={o.origen} className="pn-perd tono-neutro">
                    <span>{o.origen}</span>
                    <div className="pn-perd-barra"><div style={{ width: `${(100 * o.conversaciones) / maxOrigen}%` }} /></div>
                    <b>{int(o.conversaciones)}</b><small>{int(o.responden)} responden ({pct(ratio(o.responden, o.conversaciones))})</small>
                  </div>
                )) : <p className="pn-vacio">Sin datos todavía.</p>}
              </div>
            </Seccion>
            <Seccion titulo="Panel para la consultoría" sub="Una página aparte, con su propia contraseña, con el embudo, las respuestas, las agendas, la asistencia, el cierre y los motivos. No incluye importes, facturación, gastos, anuncios, nombres ni usuarios: esos datos no se envían a esa página.">
              <div className="pn-consul-acc">
                <p>Enlace: <b>https://fitcondamian.com/consultoria</b> <button type="button" className="pn-link" onClick={() => navigator.clipboard?.writeText("https://fitcondamian.com/consultoria")}>Copiar</button></p>
                <p className="pn-sub">{consul.activo ? `Acceso activo${consul.creado ? ` desde el ${dia(consul.creado)}` : ""}.` : "Acceso desactivado."}</p>
                {consul.clave && <p className="pn-consul-clave">Contraseña nueva: <code>{consul.clave}</code> <button type="button" className="pn-link" onClick={() => navigator.clipboard?.writeText(consul.clave || "")}>Copiar</button><br /><span className="pn-sub">Cópiala ahora: no se vuelve a mostrar. Al cambiarla se cierran las sesiones abiertas de la consultoría.</span></p>}
                <div className="pn-consul-btns">
                  <button type="button" className="pn-btn" onClick={() => accesoConsul("generar")}>{consul.activo ? "Cambiar contraseña" : "Activar y crear contraseña"}</button>
                  {consul.activo && <button type="button" className="pn-link" onClick={() => { if (confirm("¿Desactivar el acceso de la consultoría? Dejará de poder entrar.")) accesoConsul("desactivar"); }}>Desactivar acceso</button>}
                </div>
              </div>
            </Seccion>
            <Seccion titulo="Conexiones">
              <div className="pn-conex">
                {[
                  { n: "Mensajes de Instagram (Meta)", ok: Boolean(datos.meta.dms), t: "Todos los DMs, los mande quien los mande (setter IA de The Collie o tú): embudo, conversaciones, ofertas y datos", e: datos.meta.dms ? `Leídos ${hace(datos.meta.dms)} · embudo calculado ${hace(datos.meta.embudo)}` : "Pendiente de la primera lectura" },
                  { n: "Setter IA (The Collie)", ok: false, t: "Métricas propias del bot (no hacen falta para el embudo: sus mensajes ya llegan por Meta)", e: "Sin API pública: solo se conectaría si The Collie ofrece API o webhooks" },
                  { n: "Calendario de GoHighLevel", ok: Boolean(datos.meta.ghl), t: "Llamadas agendadas, asistencia y resultados", e: datos.meta.ghl ? `Leído ${hace(datos.meta.ghl)}` : `Pendiente: falta GHL_TOKEN en Vercel · agendas guardadas hasta ${hace(datos.meta.agendas)}` },
                  { n: "Meta Ads", ok: conexiones.meta, t: "Gasto, coste por seguidor, por conversación, por agenda y por venta", e: conexiones.meta ? `Conectado · ${hace(datos.meta.anuncios)}` : "Pendiente de conectar" },
                  { n: "Estadísticas de Instagram", ok: conexiones.meta, t: "Visualizaciones, alcance, guardados y seguidores por publicación; seguidores nuevos al día", e: conexiones.meta ? `Conectado · ${hace(datos.instagram?.leido)}` : "Pendiente de conectar" },
                  { n: "Hotmart", ok: Boolean(conexiones.hotmart), t: "Ventas y facturación automáticas", e: conexiones.hotmart ? `Conectado · ${hace(datos.meta.ventas)}` : "Pendiente de conectar" },
                  { n: "Stripe", ok: conexiones.stripe, t: "Ventas y facturación automáticas", e: conexiones.stripe ? `Conectado · ${hace(datos.meta.ventas)}` : "Pendiente de conectar" },
                { n: "Whop", ok: Boolean(conexiones.whop), t: "Ventas y facturación automáticas", e: conexiones.whop ? `Conectado · ${hace(datos.meta.ventas)}` : "Pendiente de conectar (falta WHOP_API_KEY en Vercel)" },
                ].map((c) => (
                  <div key={c.n} className={`pn-conx ${c.ok ? "is-ok" : ""}`}>
                    <span className={`pn-dot ${c.ok ? "tono-ok" : "tono-warn"}`} aria-hidden="true" />
                    <div><b>{c.n}</b><small>{c.t}</small></div>
                    <span className="pn-conx-e">{c.e}</span>
                  </div>
                ))}
              </div>
            </Seccion>
          </>
        )}
      </main>
    </div>
  );
}
