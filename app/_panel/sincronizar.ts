// Lee Ninjo y guarda en el almacén del panel. Lo usan el cron diario, el botón "Actualizar" y la apertura del panel.
import { AGENTE, enParalelo, ninjo, ninjoHerramienta, ninjoHerramientaTextos, ninjoListo } from "./ninjo";
import { createHash } from "crypto";
import { guardar, guardarImagen, leer, marcarSync } from "./store";
import { anunciosMeta, competenciaMeta, creativosMeta, historiasMeta, instagramMeta, metaListo, perfilMeta, publicacionesMeta, seguidoresDetalle, type Creativo, type Historia } from "./meta";
import { ghlListo, syncGHL } from "./ghl";
import { syncComentarios, syncDMs, type ComentarioIG, type ConvDM } from "./dms";
import { hotmartListo, stripeListo, type Venta, ventasHotmart, ventasStripe, ventasWhop, whopListo } from "./ventas";

const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" });
export const diaMadrid = (iso: string | Date) => {
  const d = typeof iso === "string" ? new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`) : iso;
  return fmtDia.format(d);
};
const sumarDias = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
// Desfase de Madrid (+01:00 / +02:00) en una fecha dada.
const offsetMadrid = (dia: string) => {
  const h = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(new Date(`${dia}T12:00:00Z`));
  return Number(h) - 12 === 2 ? "+02:00" : "+01:00";
};

// ---------- Actualización rápida ----------
type Schedule = { schedule_id: string; contact_id?: string; email?: string; datetime: string; created_at: string; status: string; source?: string; name?: string; first_name?: string; last_name?: string; instagram_username?: string; phone_number?: string; agent_id?: string | null };

// Perfil, foto diaria de seguidores y publicaciones: directamente de Instagram (Meta).
export async function syncPerfil(): Promise<Record<string, number | string>> {
  const res: Record<string, number | string> = {};
  const hoy = diaMadrid(new Date());
  const p = await perfilMeta();
  await guardar("perfil", { cuenta: p.username, seguidores: p.followers_count, publicaciones: p.media_count }); await marcarSync("perfil");
  const seg = await leer<Record<string, unknown>>("seguidores", {});
  seg[hoy] = { fecha: hoy, seguidores: p.followers_count, publicaciones: p.media_count };
  await guardar("seguidores", seg); await marcarSync("seguidores"); res.seguidores = p.followers_count;
  const tipos: Record<string, string> = { VIDEO: "Reel", CAROUSEL_ALBUM: "Carrusel", IMAGE: "Foto" };
  const publicaciones = (await publicacionesMeta(30)).map((x) => {
    const m = String(x.permalink || "").match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/);
    return { id: x.id, codigo: m ? m[1] : x.id, fecha: x.timestamp, tipo: tipos[x.media_type || ""] || x.media_type || "", texto: String(x.caption || "").replace(/\s+/g, " ").slice(0, 90), enlace: x.permalink || "", likes: x.like_count || 0, comentarios: x.comments_count || 0 };
  });
  await guardar("publicaciones", publicaciones); await marcarSync("publicaciones"); res.publicaciones = publicaciones.length;
  return res;
}

// Antiguo setter (Ninjo): agendas y orígenes. Ya no se usa; se mantiene solo por si vuelve a hacer falta.
export async function syncRapida(): Promise<Record<string, number | string>> {
  const res: Record<string, number | string> = {};
  const hoy = diaMadrid(new Date()); void hoy;

  // Agendas (todas las páginas)
  const todas: Schedule[] = [];
  for (let page = 1; page <= 20; page++) {
    const r = await ninjo<{ schedules: Schedule[]; total_pages: number }>("/api/v1/schedules/search", { method: "POST", body: { timezone: "Europe/Madrid", limit: 100, page, sort: "datetime_desc" } });
    todas.push(...(r.schedules || []));
    if (page >= (r.total_pages || 1)) break;
  }
  const agendas = todas.map((s) => {
    const titulo = String(s.name || "").split(" - ")[0].trim();
    return {
      id: s.schedule_id, contacto: s.contact_id || "", fecha: s.datetime, reservada: s.created_at, estado: s.status, origen: s.source || "",
      nombre: titulo || [s.first_name, s.last_name].filter((x) => x && x !== "Llamada Agendada").join(" "),
      instagram: s.instagram_username || "", telefono: s.phone_number || "", setter: s.agent_id ? "sí" : "no",
      email: String(s.email || "").toLowerCase(),
    };
  });
  await guardar("agendas", agendas); await marcarSync("agendas"); res.agendas = agendas.length;

  // Origen de las conversaciones del setter
  const nombres: Record<string, string> = { "Organic DM": "DM orgánico", Comment: "Comentario", "Story Reply": "Respuesta a historia" };
  const origenes: Record<string, { origen: string; conversaciones: number; agendas: number }[]> = {};
  await enParalelo([7, 14, 30, 90], 4, async (dias) => {
    const r = await ninjo<{ sources?: { source: string; total_conversations?: number; bookings_sent?: number }[] }>("/api/v1/analytics/agent-insights", { query: { agent_id: AGENTE, days: dias, sections: "sources" } });
    origenes[String(dias)] = (r.sources || []).map((s) => ({ origen: nombres[s.source] || s.source, conversaciones: s.total_conversations || 0, agendas: s.bookings_sent || 0 }));
  });
  await guardar("origenes", origenes); await marcarSync("origenes");

  // Comprobación cruzada: recuento propio de Ninjo de mensajes manuales (autor "automation") por ventana de días.
  const manuales: Record<string, number> = {};
  await enParalelo([1, 7, 14, 30], 4, async (dias) => {
    const r = await ninjo<{ channels?: { messages?: { automation?: number } }[] }>("/api/v1/analytics/agent-insights", { query: { days: dias, sections: "channels" } });
    manuales[String(dias)] = (r.channels || []).reduce((t, c) => t + (c.messages?.automation || 0), 0);
  });
  await guardar("control", { manuales_ninjo: manuales, leido: new Date().toISOString() });
  return res;
}

// ---------- Embudo por día de entrada ----------
type Mensaje = { direction?: string; author?: string; type?: string; status?: string; sent_at?: string; content?: string; comment?: { post_url?: string | null } };
type Conversacion = { conversation_id: string; contact_id: string; contact_username?: string | null; messages?: Mensaje[]; meta?: Record<string, unknown> };
type Origen = "bienvenida" | "saludo" | "historia" | "leadmagnet" | "comentario" | "palabra" | "mensaje";
const ORIGENES: Origen[] = ["bienvenida", "saludo", "historia", "leadmagnet", "comentario", "palabra", "mensaje"];
// Palabras clave de Ninjo (mensajes y comentarios). Se leen de los triggers en cada actualización completa; estas son por si falla.
let PALABRAS_CLAVE = new Set(["quiero", "info", "informacion", "carpeta", "entrenamiento", "hormonas", "guia", "firme", "solucion", "herramienta", "vaqueros", "rueda", "metodo", "regalo", "aurena", "dudas", "cansancio", "inflamacion", "plan", "antojos", "celulitis", "brazos", "espalda"]);
async function cargarPalabrasClave() {
  try {
    const t = await ninjoHerramienta<{ keywords?: { keyword: string }[]; comments?: { keyword: string }[] }>("list_triggers", { agent_id: AGENTE });
    const nuevas = [...(t.keywords || []), ...(t.comments || [])].map((k) => sinAcentosTxt(k.keyword)).filter((k) => k && !k.startsWith("all_"));
    if (nuevas.length) PALABRAS_CLAVE = new Set([...Array.from(PALABRAS_CLAVE), ...nuevas]);
  } catch {}
}
const sinAcentosTxt = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const palabras = (t: string) => sinAcentosTxt(t).replace(/[^a-zñ0-9\s]/g, " ").split(/\s+/).filter(Boolean);
const tienePalabraClave = (t: string) => palabras(t).some((w) => PALABRAS_CLAVE.has(w));

// Plantillas de apertura (sin acentos ni mayúsculas): b = bienvenida, s = mensaje a seguidora, o = otros, h = reacción a historia
const sinAcentos = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
export function tipoApertura(texto: string): "b" | "s" | "o" | "h" | null {
  const n = sinAcentos(texto);
  if ((n.includes("pillado") && n.includes("movil")) || n.includes("darte la bienvenida")) return "b";
  if (n.includes("llevo viendo") || n.includes("llevo un tiempo viendote") || n.includes("llevo viendote") || n.includes("pregunta super rapida") || n.includes("desde que me sigues")
    // Plantillas de The Collie (desde el 14/12): "te quería hacer una preguntita rápida… estoy mejorando mi contenido" y "he visto que te ha gustado mi publicación".
    || n.includes("preguntita rapida") || n.includes("mejorando mi contenido") || n.includes("te ha gustado mi publicacion")) return "s";
  if (n.includes("darle algun consejo") || n.includes("video de trabajo a turnos")) return "o";
  if (n.includes("reaccionado a mi historia")) return "h";
  return null;
}

// Oferta de llamada (propuesta de calendario): el setter propone la asesoría/llamada o pide correo y teléfono para la invitación.
const OFERTA = /asesoria personalizada|tener una (reunion|llamada|videollamada|asesoria)|hacer una (llamada|videollamada|reunion)|(dime|pasame|dame|mandame|enviame)( por fi| porfa)? (tu |el )?(correo|email|mail|numero|telefono|nombre completo)|correo y telefono|telefono y correo|numero y correo|(mando|envio) (ahora )?la invitacion|(crear|enviarte|mandarte) la invitacion|dejartelo apuntado|que disponibilidad tienes|que dia y a que hora|tengo huecos|reservar (tu|una) (llamada|plaza)|calendly|leadconnector|widget\/booking/;
const NO_OFERTA = /closer|jefe de ventas|equipo de ventas|setter/;

function clasificar(c: Conversacion) {
  const msgs = (c.messages || []).slice().sort((a, b) => String(a.sent_at || "").localeCompare(String(b.sent_at || "")));
  const m0 = msgs[0];
  if (!m0 || !m0.sent_at) return null;
  let origen: Origen; let post: string | null = null;
  const t0 = m0.sent_at;
  const n0 = sinAcentosTxt(m0.content || "");
  if (m0.direction === "OUTBOUND") {
    if (m0.type === "COMMENT" || m0.type === "PRIVATE_REPLY" || m0.status === "FAILED") return null;
    if (/closer|equipo de ventas|ampliando equipo|setter/.test(n0)) return null; // captación de equipo, no son clientas
    origen = /bienvenida/.test(n0) ? "bienvenida" : /historia/.test(n0) ? "historia" : "saludo";
  } else if (m0.type === "COMMENT") {
    const m = String(m0.comment?.post_url || "").match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/);
    post = m ? m[1] : null;
    // Lead magnet: comentan una palabra clave (o una o dos palabras) y les escribimos por privado.
    const ws = palabras(m0.content || "");
    const leEscribimos = msgs.slice(1).some((x) => x.direction === "OUTBOUND" && x.type !== "COMMENT");
    origen = tienePalabraClave(m0.content || "") || (ws.length > 0 && ws.length <= 2 && ws.join("").length >= 3 && leEscribimos) ? "leadmagnet" : "comentario";
  } else {
    origen = tienePalabraClave(m0.content || "") && palabras(m0.content || "").length <= 4 ? "palabra" : "mensaje";
  }
  // Conversan: responden por privado después de nuestro primer mensaje. Las que nos escriben ellas cuentan siempre.
  const primeraSalida = msgs.find((m) => m.direction === "OUTBOUND" && m.type !== "COMMENT" && String(m.sent_at || "") >= t0);
  const conversan = origen === "mensaje" || (origen === "palabra"
    ? Boolean(primeraSalida) && msgs.some((m) => m.direction === "INBOUND" && m.type !== "COMMENT" && String(m.sent_at || "") > String(primeraSalida?.sent_at))
    : msgs.slice(1).some((m) => m.direction === "INBOUND" && m.type !== "COMMENT" && String(m.sent_at || "") > t0));
  return { dia: diaMadrid(t0), origen, post, conversan, contacto: c.contact_id };
}

async function idsContactos(filtro: { id: string; value: string }, desde: string, hasta: string): Promise<Set<string>> {
  const ids = new Set<string>();
  for (let page = 1; page <= 20; page++) {
    type Lista = { contacts?: { id: string }[]; totalCount?: number };
    const r = await ninjo<Lista & { data?: Lista & { data?: Lista }; result?: Lista & { data?: Lista } }>("/api/v1/crm/list_crm_contacts", {
      method: "POST", body: { input: { page, pageSize: 100, columnFilters: [filtro, { id: "createdAt", value: [desde, hasta] }] } },
    });
    const d: Lista = [r.data?.data, r.data, r.result?.data, r.result, r].find((x) => x && Array.isArray(x.contacts)) || {};
    (d.contacts || []).forEach((c) => ids.add(c.id));
    if (page * 100 >= (d.totalCount || 0)) break;
  }
  return ids;
}

// ---------- Tema del contenido por el que llega cada persona ----------
export const TEMAS: [string, RegExp][] = [
  ["Turnos", /turno|noche|rotativ|cuadrante|horario/],
  ["Cansancio y energía", /cansad|energia|agotad|sin fuerza/],
  ["Inflamación y barriga", /hinchad|inflam|barriga|tripa|embarazada/],
  ["Brazos y flacidez", /brazo|flacidez|colgante/],
  ["Espalda", /espalda/],
  ["Mamá / madres", /\bmama\b|madre|mi madre|hijos?\b/],
  ["Recetas y comida", /receta|kebab|mcdonald|comida rapida|cena|recetas/],
  ["Ropa y verse bien", /ropa|pantalon|vaquer|talla/],
  ["Constancia y lunes", /bucle|lunes|empiezo|motivad|constan/],
  ["Gimnasio y rutina", /gimnasio|\bgym\b|verguenza|rutina/],
];
const MENCIONA_CONTENIDO = /video|contenido|reel|publicaci|anuncio|publicidad|me salio|me salieron|he visto|vi un|vi tu|te vi|por lo que (has )?dicho|lo que comentas/;
export function temaDe(texto: string): string | null {
  const n = sinAcentos(texto);
  return TEMAS.find(([, re]) => re.test(n))?.[0] || null;
}

// ---------- Dónde se pierde cada persona (detalle del embudo) ----------
const CATEGORIAS: [string, RegExp][] = [
  ["llamada", /llamada|videollamada|agendar|agenda|calendario|hueco|reservar|enlace|link/],
  ["datos", /correo|email|e-mail|mail|telefono|whatsapp|tu numero/],
  ["dinero", /invertir|inversion|precio|presupuesto|dinero|pagar|cuesta|euros|€/],
  ["probado", /has probado|probaste|has intentado|intentaste|que has hecho|has hecho algo/],
  ["tiempo", /cuanto tiempo|hace cuanto|desde cuando|cuantos anos|cuantos meses/],
  ["motivo", /por que ahora|importante para ti|que te ha hecho|que pasaria|como te sentirias|imaginate|del 1 al 10|que significaria/],
  ["situacion", /trabajo|turno|horario|hijos|peques|rutina|dia a dia|edad|tienes anos|a que te dedicas/],
  ["objetivo", /objetivo|te gustaria|quieres conseguir|cambiar|bajar|perder|energia|peso|ropa|cuerpo|cuesta mas/],
  ["apertura", /pillado|bienvenida|llevo viendo|viendote|reaccionado a mi historia/],
  ["agradecimiento", /gracias|me alegra|genial|perfecto/],
];
function categoria(texto: string): string {
  const n = sinAcentos(texto);
  return CATEGORIAS.find(([, re]) => re.test(n))?.[0] || "otra";
}
const franjaDe = (iso: string) => { const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }).format(new Date(iso))); return h < 6 ? "00-05" : h < 10 ? "06-09" : h < 14 ? "10-13" : h < 19 ? "14-18" : "19-23"; };
type Det = { estado: Record<string, number>; turnos: Record<string, number>; cat: Record<string, number>; ej: Record<string, string[]> };
type Perdidas = { p1_franja: Record<string, number>; p1_perdidas_franja: Record<string, number>; p1_seguimiento: number; p1_sin_seguimiento: number; p2: Det; p3: Det; sin_contestar: { u: string; c: string; ult: string; h: number }[]; datos: { u: string; c: string }[] };
const nuevoDet = (): Det => ({ estado: {}, turnos: {}, cat: {}, ej: {} });
const nuevasPerdidas = (): Perdidas => ({ p1_franja: {}, p1_perdidas_franja: {}, p1_seguimiento: 0, p1_sin_seguimiento: 0, p2: nuevoDet(), p3: nuevoDet(), sin_contestar: [], datos: [] });
const sumarEn = (o: Record<string, number>, k: string, v = 1) => { o[k] = (o[k] || 0) + v; };
// Dónde se paró una conversación: quién escribió lo último, cuántas veces respondió la persona y qué le preguntamos antes de callarse.
function puntoDeParada(c: Conversacion, det: Det, p: Perdidas) {
  const msgs = (c.messages || []).filter((m) => m.sent_at && m.status !== "FAILED" && m.type !== "COMMENT").sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
  if (!msgs.length) return;
  const ult = msgs[msgs.length - 1];
  const horas = Math.round((Date.now() - new Date(String(ult.sent_at)).getTime()) / 36e5);
  let turnos = 0;
  msgs.forEach((m, i) => { if (m.direction === "INBOUND" && (i === 0 || msgs[i - 1].direction !== "INBOUND")) turnos++; });
  sumarEn(det.turnos, turnos >= 6 ? "6+" : turnos >= 4 ? "4-5" : String(turnos));
  if (horas < 24) { sumarEn(det.estado, "curso"); return; }
  if (ult.direction === "INBOUND") {
    sumarEn(det.estado, "setter");
    if (p.sin_contestar.length < 40) p.sin_contestar.push({ u: c.contact_username || "", c: c.contact_id, ult: String(ult.content || `[${ult.type || "mensaje"}]`).replace(/\s+/g, " ").slice(0, 140), h: horas });
    return;
  }
  sumarEn(det.estado, "persona");
  // Último bloque de mensajes del setter: se usa el último con pregunta (o el último).
  const bloque: Mensaje[] = [];
  for (let i = msgs.length - 1; i >= 0 && msgs[i].direction === "OUTBOUND"; i--) bloque.unshift(msgs[i]);
  const clave = [...bloque].reverse().find((m) => /\?/.test(m.content || "")) || bloque[bloque.length - 1];
  const texto = String(clave?.content || "").replace(/\s+/g, " ").trim();
  const cat = categoria(texto);
  sumarEn(det.cat, cat);
  const ej = (det.ej[cat] ||= []);
  if (texto && ej.length < 3 && !ej.includes(texto.slice(0, 220))) ej.push(texto.slice(0, 220));
}

// Conversaciones leídas de Meta (copia "dms") con la forma que usa el embudo. Si la persona comentó en una publicación
// poco antes de que le escribiéramos, se añade ese comentario como primer mensaje (lead magnet de comentario).
export async function conversacionesMeta(desde: string): Promise<Conversacion[]> {
  const cache = await leer<Record<string, ConvDM>>("dms", {});
  const coms = await leer<Record<string, ComentarioIG>>("comentarios_ig", {});
  const porUsuario = new Map<string, ComentarioIG[]>();
  Object.values(coms).forEach((c) => { if (c.u) { const l = porUsuario.get(c.u) || []; l.push(c); porUsuario.set(c.u, l); } });
  const desdeIso = new Date(`${desde}T00:00:00${offsetMadrid(desde)}`).toISOString();
  return Object.values(cache).filter((c) => c.upd >= desdeIso && c.msgs.length && c.pid).map((c) => {
    const msgs: Mensaje[] = c.msgs.map((m) => ({ direction: m.o ? "OUTBOUND" : "INBOUND", type: m.k || "TEXT", sent_at: m.t, content: m.x || "" }));
    const m0 = msgs[0];
    if (m0.direction === "OUTBOUND" && c.u) {
      const t0 = new Date(String(m0.sent_at)).getTime();
      const com = (porUsuario.get(c.u.toLowerCase()) || []).filter((x) => { const t = new Date(x.t).getTime(); return t <= t0 && t0 - t < 2 * 864e5; }).sort((a, b) => b.t.localeCompare(a.t))[0];
      if (com) msgs.unshift({ direction: "INBOUND", type: "COMMENT", sent_at: com.t, content: com.x, comment: { post_url: com.p } });
    }
    return { conversation_id: c.id, contact_id: c.pid, contact_username: c.u, messages: msgs };
  });
}

export async function syncEmbudo(diasAtras = 21, opciones: { fuente?: "meta" | "ninjo"; simular?: boolean } = {}): Promise<Record<string, unknown>> {
  const fuente = opciones.fuente || (ninjoListo() ? "ninjo" : "meta");
  const hoy = diaMadrid(new Date());
  // Cubre al menos las últimas `diasAtras` jornadas y, siempre, el mes en curso desde el día 1.
  const inicioMes = `${hoy.slice(0, 8)}01`;
  const hace = sumarDias(hoy, -diasAtras);
  const desde = inicioMes < hace ? inicioMes : hace, hasta = hoy; // hoy va parcial y se completa en la siguiente lectura
  type Pagina = { conversations: Conversacion[]; total_pages: number; total_count: number; excluded_by_has_agent?: number };
  const convs = new Map<string, Conversacion>();
  let final = new Set<string>(), datos = new Set<string>();
  let p1: Pagina = { conversations: [], total_pages: 0, total_count: 0 };
  if (fuente === "ninjo") {
    await cargarPalabrasClave();
    const base = { has_agent: "any", channel: "INSTAGRAM", sort_by: "first_message_at", limit: 100,
      // Todas las conversaciones con actividad desde `desde`: así entran también los mensajes enviados en conversaciones antiguas.
      last_message_after: `${desde}T00:00:00${offsetMadrid(desde)}` };
    // Por MCP: la API normal solo devuelve conversaciones con agente y aquí hacen falta todas (has_agent "any").
    const buscar = (page: number) => ninjoHerramienta<Pagina>("search_conversations", { ...base, page });
    p1 = await buscar(1);
    // Si la API deja fuera las conversaciones sin agente (bienvenidas sin respuesta), el embudo saldría mal: no se toca lo guardado.
    if ((p1.excluded_by_has_agent || 0) > 0) {
      return { omitido: `La API de Ninjo dejó fuera ${p1.excluded_by_has_agent} conversaciones sin agente; se conserva el embudo guardado.` };
    }
    const resto = await enParalelo(Array.from({ length: Math.max(0, (p1.total_pages || 1) - 1) }, (_, i) => i + 2), 4,
      (page) => buscar(page));
    [p1, ...resto].forEach((p) => (p.conversations || []).forEach((c) => convs.set(c.conversation_id, c)));

    const desdeContactos = sumarDias(hoy, -(diasAtras + 40));
    [final, datos] = await Promise.all([
      idsContactos({ id: "booking_data_requested", value: "true" }, desdeContactos, sumarDias(hoy, 1)),
      idsContactos({ id: "email_shared", value: "@" }, desdeContactos, sumarDias(hoy, 1)),
    ]);
  } else {
    (await conversacionesMeta(desde)).forEach((c) => convs.set(c.conversation_id, c));
  }

  type Dia = Record<string, unknown> & { ids: Record<Origen, string[]>; pd: Record<Origen, Perdidas> };
  const embudo: Record<string, Dia> = {};
  for (let d = desde; d <= hasta; d = sumarDias(d, 1)) {
    const doc: Dia = { fecha: d, conversaciones_revisadas: 0, ids: Object.fromEntries(ORIGENES.map((o) => [o, []])) as unknown as Record<Origen, string[]>, pd: Object.fromEntries(ORIGENES.map((o) => [o, nuevasPerdidas()])) as unknown as Record<Origen, Perdidas> };
    ORIGENES.forEach((o) => ["entran", "conversan", "final", "datos"].forEach((k) => { doc[`${o}_${k}`] = 0; }));
    ["b", "s", "o", "h"].forEach((t) => { doc[`ap_${t}`] = 0; doc[`ap_${t}_resp`] = 0; }); doc.ap_nuevo = 0;
    doc.ap_manual = 0;
    embudo[d] = doc;
  }
  // KPIs por evento (día en que ocurre, no día de entrada): primera conversación de ida y vuelta y primera oferta de llamada.
  const primConv = new Map<string, string>(), primOferta = new Map<string, string>(), primDatos = new Map<string, string>();
  convs.forEach((c) => {
    if (!clasificar(c)) return;
    const ms = (c.messages || []).filter((m) => m.sent_at && m.status !== "FAILED" && m.type !== "COMMENT").sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
    let salida = false; let conv = ""; let oferta = ""; let dat = "";
    for (const m of ms) {
      const t = String(m.sent_at);
      if (m.direction === "OUTBOUND") { salida = true; if (!oferta && OFERTA.test(sinAcentosTxt(m.content || "")) && !NO_OFERTA.test(sinAcentosTxt(m.content || ""))) oferta = t; }
      else if (m.direction === "INBOUND") {
        if (salida && !conv) conv = t;
        if (!dat && oferta && /@[a-z0-9-]+\.|\[correo\]|(\+?\d[\d\s]{8,})/i.test(String(m.content || ""))) dat = t;
      }
    }
    const pon = (mapa: Map<string, string>, t: string) => { if (t && (!mapa.get(c.contact_id) || t < String(mapa.get(c.contact_id)))) mapa.set(c.contact_id, t); };
    pon(primConv, conv); pon(primOferta, oferta); pon(primDatos, dat);
  });
  const sumarEvento = (mapa: Map<string, string>, k: string) => mapa.forEach((t) => { const e = embudo[diaMadrid(t)]; if (e) e[k] = ((e[k] as number) || 0) + 1; });
  Object.values(embudo).forEach((e) => { e.k_conv = 0; e.k_ofertas = 0; e.k_datos = 0; });
  sumarEvento(primConv, "k_conv"); sumarEvento(primOferta, "k_ofertas"); sumarEvento(primDatos, "k_datos");
  // Sin Ninjo: "llega al final" = le hicimos la oferta de llamada; "datos" = dio correo o teléfono después de la oferta.
  if (fuente === "meta") { final = new Set(primOferta.keys()); datos = new Set(primDatos.keys()); }

  const contenido: Record<string, { post: string; fecha: string; entran: number; conversan: number; final: number; datos: number; ids: string[] }> = {};
  type Recorrido = { u: string; origen: string; entrada: string; respondio?: string; ultimo: string; post?: string; n: number; final?: boolean; datos?: boolean;
    dolor?: string; objetivo?: string; resumen?: string; interes?: string; dice?: string; tema?: string; temaFuente?: string };
  const recorridos: Record<string, Recorrido> = {};
  const vistos = new Set<string>();
  convs.forEach((c) => {
    const r = clasificar(c);
    if (!r || !embudo[r.dia]) return;
    const e = embudo[r.dia];
    e.conversaciones_revisadas = (e.conversaciones_revisadas as number) + 1;
    const clave = `${r.dia}|${r.origen}|${r.contacto}`;
    if (vistos.has(clave)) return;
    vistos.add(clave);
    // Recorrido de la persona: cuándo entró, por dónde, cuándo respondió.
    {
      const ms = (c.messages || []).filter((m) => m.sent_at && m.status !== "FAILED").sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
      const t0 = String(ms[0]?.sent_at || "");
      const resp = r.origen === "mensaje" ? t0 : String(ms.find((m) => m.direction === "INBOUND" && m.type !== "COMMENT" && String(m.sent_at) > t0)?.sent_at || "");
      const ult = String(ms[ms.length - 1]?.sent_at || "");
      const prev = recorridos[r.contacto];
      // Lo que ella cuenta al principio y el análisis de Ninjo (dolor, objetivo, resumen).
      const suyos = ms.filter((m) => m.direction === "INBOUND" && m.type !== "COMMENT").slice(0, 4).map((m) => String(m.content || "").replace(/\s+/g, " ").trim()).filter(Boolean);
      const dice = suyos.join(" · ").slice(0, 500);
      const meta = c.meta || {};
      const txt = (k: string) => (typeof meta[k] === "string" && String(meta[k]).trim() ? String(meta[k]).trim().slice(0, 400) : undefined);
      // Tema: el reel comentado (lead magnet) o lo que ella dice del vídeo que vio.
      let tema: string | undefined; let temaFuente: string | undefined;
      const comentario = ms[0]?.type === "COMMENT" ? String(ms[0].content || "") : "";
      if (r.post) { tema = temaDe(comentario) || undefined; temaFuente = "comentó en un reel"; }
      if (!tema && suyos.length) {
        const todo = suyos.join(" ");
        const t = temaDe(todo);
        if (t) { tema = t; temaFuente = MENCIONA_CONTENIDO.test(sinAcentos(todo)) ? "dice que vio un vídeo" : "lo que cuenta"; }
      }
      const nuevo = { u: c.contact_username || "", origen: r.origen, entrada: t0, respondio: resp || undefined, ultimo: ult, post: r.post || undefined, n: ms.length,
        dolor: txt("pain_point"), objetivo: txt("goal_shared"), resumen: txt("summary"), interes: txt("program_interest"), dice: dice || undefined, tema, temaFuente };
      if (!prev || t0 < prev.entrada) recorridos[r.contacto] = nuevo;
    }
    const inc = (k: string, v = 1) => { e[`${r.origen}_${k}`] = (e[`${r.origen}_${k}`] as number) + v; };
    const llega = final.has(r.contacto), da = datos.has(r.contacto);
    inc("entran");
    if (r.conversan) { inc("conversan"); e.ids[r.origen].push(r.contacto); }
    if (llega) inc("final");
    if (da) inc("datos");
    // Detalle de dónde se pierde.
    const pd = e.pd[r.origen];
    if (r.origen === "bienvenida" || r.origen === "saludo" || r.origen === "historia") {
      const ms = (c.messages || []).filter((m) => m.sent_at).sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
      const fr = franjaDe(String(ms[0]?.sent_at));
      sumarEn(pd.p1_franja, fr);
      if (!r.conversan) {
        sumarEn(pd.p1_perdidas_franja, fr);
        if (ms.slice(1).some((m) => m.direction === "OUTBOUND" && m.status !== "FAILED")) pd.p1_seguimiento++; else pd.p1_sin_seguimiento++;
      }
    }
    if (r.conversan && !llega) puntoDeParada(c, pd.p2, pd);
    if (llega && !da) puntoDeParada(c, pd.p3, pd);
    if (da && pd.datos.length < 60) pd.datos.push({ u: c.contact_username || "", c: c.contact_id });
    if ((r.origen === "comentario" || r.origen === "leadmagnet") && r.post) {
      const id = `${r.post}_${r.dia}`;
      const p = (contenido[id] ||= { post: r.post, fecha: r.dia, entran: 0, conversan: 0, final: 0, datos: 0, ids: [] });
      p.entran++; if (r.conversan) { p.conversan++; p.ids.push(r.contacto); } if (llega) p.final++; if (da) p.datos++;
    }
  });

  const ofertasSinFlag = Array.from(primOferta.keys()).filter((id) => !final.has(id)).length;
  const contactosConv = new Set(Array.from(convs.values()).map((c) => c.contact_id));
  const flagSinOferta = Array.from(final).filter((id) => contactosConv.has(id) && !primOferta.has(id)).length;

  // Mensajes de apertura enviados cada día (estén o no al principio de la conversación) y si respondieron después.
  convs.forEach((c) => {
    const msgs = (c.messages || []).slice().sort((a, b) => String(a.sent_at || "").localeCompare(String(b.sent_at || "")));
    msgs.forEach((m, i) => {
      if (m.direction !== "OUTBOUND" || m.status === "FAILED" || !m.sent_at) return;
      if (m.author === "automation") {
        const em = embudo[diaMadrid(m.sent_at)];
        if (em) em.ap_manual = ((em.ap_manual as number) || 0) + 1; // todo lo que el setter manda a mano (fuera de Ninjo)
      }
      const t = tipoApertura(m.content || "");
      if (!t) {
        // Primer mensaje nuestro con un texto que no es de ninguna plantilla conocida: puede ser una plantilla nueva del setter.
        const previos = msgs.slice(0, i).filter((x) => x.type !== "COMMENT");
        if (!previos.length && (m.type === "TEXT" || !m.type) && !/closer|equipo de ventas|ampliando equipo|setter/.test(sinAcentosTxt(m.content || ""))) {
          const en = embudo[diaMadrid(m.sent_at)];
          if (en) en.ap_nuevo = ((en.ap_nuevo as number) || 0) + 1;
        }
        return;
      }
      const e = embudo[diaMadrid(m.sent_at)];
      if (!e) return;
      const resp = msgs.slice(i + 1).some((x) => x.direction === "INBOUND" && x.type !== "COMMENT" && String(x.sent_at || "") > String(m.sent_at));
      e[`ap_${t}`] = ((e[`ap_${t}`] as number) || 0) + 1;
      e[`ap_${t}_resp`] = ((e[`ap_${t}_resp`] as number) || 0) + (resp ? 1 : 0);
    });
  });

  Object.entries(recorridos).forEach(([id, rc]) => { if (final.has(id)) rc.final = true; if (datos.has(id)) rc.datos = true; });
  const sumaAp = (k: string) => Object.values(embudo).reduce((t, d) => t + (Number(d[k]) || 0), 0);
  if (opciones.simular) {
    // Compara día a día con lo guardado (sin escribir nada).
    const guardado = await leer<Record<string, Record<string, unknown>>>("embudo", {});
    const resumen = (v?: Record<string, unknown>) => {
      if (!v) return null;
      const sum = (suf: string) => ORIGENES.reduce((t, o) => t + (Number(v[`${o}${suf}`]) || 0), 0);
      return { entran: sum("_entran"), conversan: sum("_conversan"), ap_b: v.ap_b, ap_b_resp: v.ap_b_resp, ap_s: v.ap_s, ap_s_resp: v.ap_s_resp, k_conv: v.k_conv, k_ofertas: v.k_ofertas, k_datos: v.k_datos,
        origenes: Object.fromEntries(ORIGENES.map((o) => [o, Number(v[`${o}_entran`]) || 0])) };
    };
    return { fuente, desde, hasta, conversaciones: convs.size, dias: Object.keys(embudo).sort().map((d) => ({ dia: d, nuevo: resumen(embudo[d]), guardado: resumen(guardado[d]) })) };
  }
  const recGuardado = await leer<Record<string, Recorrido>>("recorridos", {});
  const limiteRec = sumarDias(hoy, -400);
  // Al pasar a Meta, los recorridos de Ninjo (otro identificador de contacto) de estos días se sustituyen por los nuevos.
  if (fuente === "meta") Object.keys(recGuardado).forEach((id) => { if (id.includes("-") && String(recGuardado[id].entrada) >= desde) delete recGuardado[id]; });
  Object.entries(recorridos).forEach(([id, rc]) => { const p = recGuardado[id]; recGuardado[id] = p && p.entrada < rc.entrada ? { ...rc, entrada: p.entrada, origen: p.origen } : rc; });
  Object.keys(recGuardado).forEach((id) => { if (String(recGuardado[id].entrada).slice(0, 10) < limiteRec) delete recGuardado[id]; });
  await guardar("recorridos", recGuardado); await marcarSync("recorridos");

  const ahora = new Date().toISOString();
  const embGuardado = await leer<Record<string, unknown>>("embudo", {});
  Object.entries(embudo).forEach(([k, v]) => { embGuardado[k] = { ...v, calculado_en: ahora, fuente }; });
  await guardar("embudo", embGuardado); await marcarSync("embudo");
  const contGuardado = await leer<Record<string, { fecha?: string }>>("contenido", {});
  Object.keys(contGuardado).forEach((k) => { const f = contGuardado[k]?.fecha; if (f && f >= desde && f <= hasta) delete contGuardado[k]; });
  Object.entries(contenido).forEach(([k, v]) => { contGuardado[k] = { ...v, calculado_en: ahora } as never; });
  await guardar("contenido", contGuardado); await marcarSync("contenido");
  return { fuente, bienvenidas: sumaAp("ap_b"), bienvenidas_resp: sumaAp("ap_b_resp"), seguidoras: sumaAp("ap_s"), seguidoras_resp: sumaAp("ap_s_resp"),
    conversaciones: convs.size, total_count: p1.total_count, excluidas: p1.excluded_by_has_agent ?? "—", final: final.size, datos: datos.size, desde, hasta,
    ofertas: primOferta.size, ofertas_sin_marca_ninjo: ofertasSinFlag, marca_ninjo_sin_oferta_detectada: flagSinOferta };
}

// ---------- Ventas (Hotmart y Stripe) ----------
export async function syncVentas(): Promise<Record<string, number | string>> {
  const desdeMs = Date.UTC(2015, 0, 1); // todo el histórico disponible
  const res: Record<string, number | string> = {};
  const todas: Venta[] = [];
  if (hotmartListo()) { const h = await ventasHotmart(desdeMs); todas.push(...h.ventas); res.hotmart = h.ventas.length; }
  if (stripeListo()) { const st = await ventasStripe(desdeMs); todas.push(...st.ventas); res.stripe = st.ventas.length; }
  if (whopListo()) {
    // Si Whop falla, no se pierden las demás ventas: se conservan las de Whop guardadas la última vez.
    try { const w = await ventasWhop(desdeMs); todas.push(...w.ventas); res.whop = w.ventas.length; res.whop_ultima = w.ventas.map((v) => v.fecha).sort().pop() || ""; }
    catch (e) { const previas = (await leer<Venta[]>("ventas", [])).filter((v) => v.fuente === "whop"); todas.push(...previas); res.whop_error = String(e).slice(0, 200); }
  }
  if (!hotmartListo() && !stripeListo() && !whopListo()) return { omitido: "sin claves de Hotmart, Stripe ni Whop" };
  await guardar("ventas", todas); await marcarSync("ventas");
  // Resumen sin datos personales: cuántas por estado y suma por moneda.
  const estados: Record<string, number> = {}, sumas: Record<string, number> = {};
  todas.forEach((v) => { estados[v.estado] = (estados[v.estado] || 0) + 1; sumas[v.moneda] = Math.round((sumas[v.moneda] || 0) + v.importe); });
  res.estados = JSON.stringify(estados); res.sumas = JSON.stringify(sumas);
  res.ultima = todas.map((v) => v.fecha).sort().pop() || "";
  return res;
}

// ---------- Meta Ads e Instagram ----------
export async function syncMeta(historico = false): Promise<Record<string, unknown>> {
  if (!metaListo()) return { omitido: "sin token de Meta" };
  const res: Record<string, unknown> = {};
  const hoy = diaMadrid(new Date());
  // Normalmente se relee el mes en curso y los dos anteriores; con «historico», todo lo que da Meta (~37 meses), por tramos de 90 días.
  const desde = historico ? sumarDias(hoy, -1110) : sumarDias(`${hoy.slice(0, 8)}01`, -62);
  try {
    const nuevas: Awaited<ReturnType<typeof anunciosMeta>> = [];
    for (let ini = desde; ini <= hoy; ini = sumarDias(ini, 90)) {
      const fin = sumarDias(ini, 89) < hoy ? sumarDias(ini, 89) : hoy;
      nuevas.push(...(await anunciosMeta(ini, fin)));
    }
    const previo = await leer<{ desde?: string; filas?: typeof nuevas }>("anuncios", {});
    const filas = [...(previo.filas || []).filter((f) => f.fecha < desde), ...nuevas].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const primero = filas[0]?.fecha || desde;
    await guardar("anuncios", { desde: primero, hasta: hoy, filas });
    res.anuncios = filas.length;
    res.gasto = Math.round(filas.reduce((t, f) => t + f.gasto, 0));
    res.conversaciones = filas.reduce((t, f) => t + f.conversaciones, 0);
    res.seguidores_anuncios = filas.reduce((t, f) => t + f.seguidores, 0);
  } catch (e) { res.anuncios_error = e instanceof Error ? e.message : String(e); }
  try {
    const pubs = await leer<{ id?: string }[]>("publicaciones", []);
    const ig = await instagramMeta(pubs.map((p) => p.id || "").filter(Boolean));
    const previo = await leer<{ seguidores_dia?: Record<string, number> }>("instagram", {});
    let altas: Record<string, number> = {}, bajas: Record<string, number> = {};
    try {
      const det = await seguidoresDetalle(historico ? 28 : 7);
      det.forEach((d) => { if (typeof d.follows === "number") altas[d.dia] = d.follows; if (typeof d.unfollows === "number") bajas[d.dia] = d.unfollows; });
    } catch (e) { res.bajas_error = e instanceof Error ? e.message : String(e); }
    const prev2 = previo as { altas_dia?: Record<string, number>; bajas_dia?: Record<string, number> };
    altas = { ...(prev2.altas_dia || {}), ...altas }; bajas = { ...(prev2.bajas_dia || {}), ...bajas };
    await guardar("instagram", { ...ig, seguidores_dia: { ...(previo.seguidores_dia || {}), ...ig.seguidores_dia }, altas_dia: altas, bajas_dia: bajas, leido: new Date().toISOString() });
    res.bajas_dias = Object.keys(bajas).length;
    res.instagram_dias = Object.keys(ig.seguidores_dia).length;
    res.instagram_medios = Object.values(ig.medios).filter((m) => Object.keys(m).length).length;
    res.metricas_ejemplo = Object.keys(Object.values(ig.medios).find((m) => Object.keys(m).length) || {}).join(",");
    if (ig.avisos.length) res.instagram_avisos = ig.avisos;
  } catch (e) { res.instagram_error = e instanceof Error ? e.message : String(e); }
  // Textos de los anuncios con gasto reciente y cuentas del sector: cada 12 horas como mucho.
  const meta = await leer<Record<string, string>>("meta", {});
  const viejo = (k: string) => !meta[k] || Date.now() - new Date(meta[k]).getTime() > 12 * 3600e3;
  try {
    const guardados = await leer<{ anuncios?: Record<string, Creativo> }>("creativos", {});
    const an = await leer<{ filas?: { fecha: string; anuncio_id: string; gasto: number }[] }>("anuncios", {});
    const limite = sumarDias(hoy, -40);
    const ids = Array.from(new Set((an.filas || []).filter((f) => f.fecha >= limite && f.gasto > 0).map((f) => f.anuncio_id)));
    const faltan = ids.filter((id) => !guardados.anuncios?.[id]);
    if (faltan.length || viejo("creativos")) {
      const nuevos = await creativosMeta(viejo("creativos") ? ids : faltan);
      await guardar("creativos", { anuncios: { ...(guardados.anuncios || {}), ...nuevos } });
      await marcarSync("creativos");
      res.creativos = Object.keys(nuevos).length;
    }
  } catch (e) { res.creativos_error = e instanceof Error ? e.message : String(e); }
  try {
    const usuarios = await leer<string[]>("competidores", []);
    if (usuarios.length && viejo("competencia")) {
      const cuentas = await competenciaMeta(usuarios);
      await guardar("competencia", { leido: new Date().toISOString(), cuentas });
      await marcarSync("competencia");
      res.competencia = cuentas.map((c) => `${c.usuario}:${c.error ? "error" : c.publicaciones.length}`).join(",");
    }
  } catch (e) { res.competencia_error = e instanceof Error ? e.message : String(e); }
  await marcarSync("anuncios");
  return res;
}

// ---------- Ejecución con registro ----------
// ---------- Historias de Instagram ----------
// Instagram solo da las métricas mientras la historia está publicada (24 h): se leen cada hora y se guarda la última lectura.
export type HistoriaGuardada = Omit<Historia, "imagen" | "video"> & { img?: boolean; vid?: boolean; leida: string; lecturas: number };
export async function syncHistorias(): Promise<Record<string, number | string>> {
  if (!metaListo()) return { omitido: "Meta no conectado" };
  const { historias, avisos } = await historiasMeta();
  const guardadas = await leer<Record<string, HistoriaGuardada>>("historias", {});
  const ahora = new Date().toISOString();
  let imagenes = 0;
  for (const h of historias) {
    const prev = guardadas[h.id];
    const m: Record<string, number> = { ...(prev?.m || {}) };
    Object.entries(h.m).forEach(([k, v]) => { m[k] = Math.max(m[k] || 0, v); });
    const nav: Record<string, number> = { ...(prev?.nav || {}) };
    Object.entries(h.nav || {}).forEach(([k, v]) => { nav[k] = Math.max(nav[k] || 0, v); });
    let img = prev?.img;
    if (!img && h.imagen) {
      try { const r = await fetch(h.imagen); if (r.ok) { await guardarImagen(`historia-${h.id}.jpg`, await r.arrayBuffer(), r.headers.get("content-type") || "image/jpeg"); img = true; imagenes++; } } catch { /* sin miniatura */ }
    }
    // El vídeo completo se guarda una vez (para analizar después qué se dice en las historias que mejor funcionan).
    let vid = prev?.vid;
    if (!vid && h.video) {
      try { const r = await fetch(h.video); if (r.ok) { await guardarImagen(`historia-${h.id}.mp4`, await r.arrayBuffer(), "video/mp4"); vid = true; } } catch { /* sin vídeo */ }
    }
    const { imagen: _i, video: _v, ...resto } = h; void _i; void _v;
    guardadas[h.id] = { ...resto, m, nav, img, vid, leida: ahora, lecturas: (prev?.lecturas || 0) + 1 };
  }
  const limite = new Date(Date.now() - 400 * 864e5).toISOString();
  Object.keys(guardadas).forEach((k) => { if (guardadas[k].fecha < limite) delete guardadas[k]; });
  if (historias.length) { await guardar("historias", guardadas); await marcarSync("historias"); }
  return { activas: historias.length, guardadas: Object.keys(guardadas).length, imagenes, ...(avisos.length ? { avisos: avisos.slice(0, 3).join(" | ") } : {}) };
}

// ---------- Comparación de plantillas de apertura ----------
// Para cada conversación que empezamos nosotros, su primer mensaje se agrupa en una plantilla (texto sin el saludo
// ni el nombre) y se sigue qué pasó después: si respondió, si hubo oferta de llamada, si dio datos, si agendó y si compró.
// Se guarda por plantilla y día de envío ("plantillas") para que el panel filtre por periodo. Sin nombres ni correos.
export type FilaPlantilla = { p: string; d: string; e: number; r: number; o: number; x: number; a: number; v: number };
export type Plantilla = { id: string; tipo: string; texto: string; desde: string; hasta: string };
const sinEmojis = (t: string) => t.replace(/[\uD83C-\uDBFF][\uDC00-\uDFFF]|[\u2600-\u27BF\uFE0F\u200D]/g, " ");
function clavePlantilla(texto: string): { clave: string; ejemplo: string } {
  const limpio = String(texto || "").replace(/\s+/g, " ").trim();
  const SALUDO = /^(hola+|holi|hey|e+y+|e+|buenas?|buenos|dias|muy|que|qué|tal|como|cómo|estas|estás)$/i;
  let saludo: string[] = [], resto = limpio, fin = "";
  // 1) Saludo con nombre hasta la primera coma, ! o ? de los primeros 40 caracteres ("Hola María, …", "Eyyy qué tal Ana! …").
  const m = limpio.slice(0, 40).match(/^[^,!?¡¿]*?[,!?]+/);
  if (m) {
    const pal = m[0].trim().replace(/[,!?]+$/, "").split(" ").filter(Boolean);
    fin = (m[0].match(/[,!?]+$/) || [""])[0];
    saludo = pal.filter((w, k) => k < pal.findIndex((x) => !SALUDO.test(sinAcentosTxt(x))) || pal.every((x) => SALUDO.test(sinAcentosTxt(x))));
    resto = limpio.slice(m[0].length).trim();
  } else {
    // 2) Sin puntuación: saludo seguido del nombre en mayúscula ("Hola María Llevo un tiempo…").
    const pal = limpio.split(" ");
    let k = 0; while (k < pal.length && k < 4 && SALUDO.test(sinAcentosTxt(pal[k]))) k++;
    if (k > 0 && pal[k] && /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+$/.test(pal[k])) { saludo = pal.slice(0, k); resto = pal.slice(k + 1).join(" "); }
  }
  const palabrasClave = sinAcentosTxt(sinEmojis(resto)).replace(/[^a-zñ0-9 ]/g, " ").split(/\s+/).filter(Boolean).slice(0, 9);
  const conNombre = saludo.length || m || resto !== limpio;
  const ejemplo = conNombre ? `${[...saludo, `{nombre}${fin}`].join(" ")} ${resto}` : limpio;
  return { clave: palabrasClave.join(" "), ejemplo: ejemplo.slice(0, 170) };
}

export async function syncPlantillas(): Promise<Record<string, unknown>> {
  const [cache, agendas, ventas, manuales] = await Promise.all([
    leer<Record<string, ConvDM>>("dms", {}),
    leer<{ email?: string; telefono?: string; instagram?: string; reservada: string; estado: string }[]>("agendas", []),
    leer<Venta[]>("ventas", []), leer<Venta[]>("ventas_manuales", []),
  ]);
  const tel9 = (t?: string) => String(t || "").replace(/\D/g, "").slice(-9);
  const agPorEmail = new Map<string, string[]>(), agPorTel = new Map<string, string[]>(), agPorUsuario = new Map<string, string[]>();
  const anota = (m: Map<string, string[]>, k: string, t: string) => { if (k) m.set(k, [...(m.get(k) || []), t]); };
  agendas.filter((a) => a.estado !== "CANCELLED").forEach((a) => {
    const t = new Date(a.reservada).toISOString();
    anota(agPorEmail, String(a.email || "").toLowerCase(), t); if (tel9(a.telefono).length === 9) anota(agPorTel, tel9(a.telefono), t);
    anota(agPorUsuario, String(a.instagram || "").toLowerCase().replace(/^@/, ""), t);
  });
  const compraPorEmail = new Map<string, string[]>();
  [...ventas, ...manuales].filter((v) => COBRADA.has(String(v.estado).toUpperCase()) && v.email).forEach((v) => anota(compraPorEmail, v.email.toLowerCase(), v.fecha));

  type Grupo = { tipo: Record<string, number>; ejemplo: string; desde: string; hasta: string; filas: Map<string, FilaPlantilla> };
  const grupos = new Map<string, Grupo>();
  for (const c of Object.values(cache)) {
    const ms = c.msgs;
    const m0 = ms[0];
    if (!m0 || !m0.o || !m0.x || m0.k) continue; // solo conversaciones que abrimos nosotros con un texto
    const { clave, ejemplo } = clavePlantilla(m0.x);
    if (!clave) continue;
    const dia = diaMadrid(m0.t);
    const tras = ms.slice(1);
    const respondio = tras.some((m) => !m.o);
    let oferta = "", datos = false;
    const emails = new Set<string>(), tels = new Set<string>();
    for (const m of tras) {
      const tx = String(m.x || "");
      if (m.o) { if (!oferta && OFERTA.test(sinAcentosTxt(tx)) && !NO_OFERTA.test(sinAcentosTxt(tx))) oferta = m.t; }
      else {
        (tx.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).forEach((e) => emails.add(e.toLowerCase().replace(/\.$/, "")));
        (tx.match(/\+?\d[\d\s.-]{7,}\d/g) || []).forEach((p) => { const k = tel9(p); if (k.length === 9) tels.add(k); });
        if (oferta && !datos && /@[a-z0-9-]+\.|(\+?\d[\d\s]{8,})/i.test(tx)) datos = true;
      }
    }
    // Agenda o compra después del primer mensaje (y como mucho 90 días después).
    const tope = new Date(new Date(m0.t).getTime() + 90 * 864e5).toISOString();
    const enVentana = (ts?: string[]) => (ts || []).some((t) => t >= m0.t && t <= tope);
    const agendo = Array.from(emails).some((e) => enVentana(agPorEmail.get(e))) || Array.from(tels).some((t) => enVentana(agPorTel.get(t))) || (c.u ? enVentana(agPorUsuario.get(c.u.toLowerCase())) : false);
    const compro = Array.from(emails).some((e) => enVentana(compraPorEmail.get(e)));
    const g: Grupo = grupos.get(clave) || { tipo: {}, ejemplo, desde: dia, hasta: dia, filas: new Map() };
    const tipo = tipoApertura(m0.x) || "otra";
    g.tipo[tipo] = (g.tipo[tipo] || 0) + 1;
    if (dia < g.desde) g.desde = dia; if (dia > g.hasta) { g.hasta = dia; g.ejemplo = ejemplo; }
    const f = g.filas.get(dia) || { p: "", d: dia, e: 0, r: 0, o: 0, x: 0, a: 0, v: 0 };
    f.e++; if (respondio) f.r++; if (oferta) f.o++; if (datos) f.x++; if (agendo) f.a++; if (compro) f.v++;
    g.filas.set(dia, f);
    grupos.set(clave, g);
  }
  // Plantilla = texto usado al menos 15 veces; el resto se junta en "Mensajes sueltos".
  const plantillas: Plantilla[] = [];
  const filas: FilaPlantilla[] = [];
  const sueltos = new Map<string, FilaPlantilla>();
  let n = 0;
  Array.from(grupos.entries()).sort((a, b) => sum(b[1]) - sum(a[1])).forEach(([, g]) => {
    const total = sum(g);
    const tipo = Object.entries(g.tipo).sort((a, b) => b[1] - a[1])[0][0];
    if (total >= 15) {
      const id = `p${++n}`;
      plantillas.push({ id, tipo, texto: g.ejemplo, desde: g.desde, hasta: g.hasta });
      g.filas.forEach((f) => filas.push({ ...f, p: id }));
    } else g.filas.forEach((f) => { const s0 = sueltos.get(f.d) || { p: "sueltos", d: f.d, e: 0, r: 0, o: 0, x: 0, a: 0, v: 0 }; (["e", "r", "o", "x", "a", "v"] as const).forEach((k) => { s0[k] += f[k]; }); sueltos.set(f.d, s0); });
  });
  if (sueltos.size) {
    const dias = Array.from(sueltos.keys()).sort();
    plantillas.push({ id: "sueltos", tipo: "otra", texto: "Mensajes sueltos (textos distintos, usados menos de 15 veces)", desde: dias[0], hasta: dias[dias.length - 1] });
    filas.push(...Array.from(sueltos.values()));
  }
  filas.sort((a, b) => a.d.localeCompare(b.d));
  await guardar("plantillas", { plantillas, filas, calculado: new Date().toISOString() });
  await marcarSync("plantillas");
  return { plantillas: plantillas.length, conversaciones: filas.reduce((t, f) => t + f.e, 0) };
  function sum(g: Grupo) { let t = 0; g.filas.forEach((f) => { t += f.e; }); return t; }
}

// ---------- Origen de cada llamada agendada (para el informe del consultor) ----------
// Une cada agenda con su conversación de Instagram (correo o teléfono escritos en el DM, o su usuario) y la clasifica:
// bienvenida, outbound (mensaje a seguidora), inbound (nos escriben ellas), lead magnet o CTA de contenido, lead magnet o CTA de historia.
export async function syncOrigenAgendas(): Promise<Record<string, unknown>> {
  const [convs, agendas] = await Promise.all([
    conversacionesMeta("2024-01-01"),
    leer<{ id: string; email?: string; telefono?: string; instagram?: string; reservada: string; estado: string }[]>("agendas", []),
  ]);
  const tel9 = (t?: string) => String(t || "").replace(/\D/g, "").slice(-9);
  const porEmail = new Map<string, Conversacion>(), porTel = new Map<string, Conversacion>(), porUsuario = new Map<string, Conversacion>();
  for (const c of convs) {
    if (c.contact_username) porUsuario.set(c.contact_username.toLowerCase(), c);
    for (const m of c.messages || []) {
      if (m.direction !== "INBOUND") continue;
      const t = String(m.content || "");
      (t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).forEach((e) => porEmail.set(e.toLowerCase().replace(/\.$/, ""), c));
      (t.match(/\+?\d[\d\s.-]{7,}\d/g) || []).forEach((p) => { const k = tel9(p); if (k.length === 9) porTel.set(k, c); });
    }
  }
  const categoria = (c: Conversacion): string => {
    const msgs = (c.messages || []).slice().sort((a, b) => String(a.sent_at || "").localeCompare(String(b.sent_at || "")));
    const m0 = msgs[0];
    if (!m0) return "otro";
    if (m0.direction === "INBOUND" && (m0.type === "STORY_REPLY" || m0.type === "STORY_MENTION"))
      return tienePalabraClave(m0.content || "") && palabras(m0.content || "").length <= 4 ? "lm_historia" : "cta_historia";
    if (m0.direction === "OUTBOUND" && tipoApertura(m0.content || "") === "b") return "bienvenida";
    const r = clasificar(c);
    switch (r?.origen) {
      case "bienvenida": return "bienvenida";
      case "saludo": return "outbound";
      case "historia": return "cta_historia";
      case "leadmagnet": return "lm_contenido";
      case "palabra": return "cta_contenido";
      case "mensaje": return "inbound";
      default: return "otro";
    }
  };
  const origen: Record<string, string> = {};
  const cuenta: Record<string, number> = {};
  agendas.forEach((a) => {
    const c = (a.email && porEmail.get(a.email.toLowerCase())) || (tel9(a.telefono).length === 9 && porTel.get(tel9(a.telefono))) || (a.instagram && porUsuario.get(a.instagram.toLowerCase().replace(/^@/, ""))) || undefined;
    const cat = c ? categoria(c) : "sin";
    origen[a.id] = cat; cuenta[cat] = (cuenta[cat] || 0) + 1;
  });
  await guardar("agendas_origen", { origen, calculado: new Date().toISOString() });
  await marcarSync("agendas_origen");
  return cuenta;
}

export async function ejecutar(via: string, completo: boolean, diasEmbudo = 21, historico = false): Promise<Record<string, unknown>> {
  const informe: Record<string, unknown> = { via, inicio: new Date().toISOString() };
  try {
    // Cada fuente va por separado: si una falla, las demás se siguen actualizando.
    try { informe.perfil = await syncPerfil(); } catch (e) { informe.perfil = { error: e instanceof Error ? e.message : String(e) }; }
    if (ninjoListo()) { try { informe.rapida = await syncRapida(); } catch (e) { informe.rapida = { error: e instanceof Error ? e.message : String(e) }; } }
    try { informe.meta = await syncMeta(historico); } catch (e) { informe.meta = { error: e instanceof Error ? e.message : String(e) }; }
    try { informe.historias = await syncHistorias(); } catch (e) { informe.historias = { error: e instanceof Error ? e.message : String(e) }; }
    if (ghlListo()) { try { informe.agendas = await syncGHL(); } catch (e) { informe.agendas = { error: e instanceof Error ? e.message : String(e) }; } }
    try { informe.ventas = await syncVentas(); } catch (e) { informe.ventas = { error: e instanceof Error ? e.message : String(e) }; }
    // Mensajes directos de Instagram leídos de Meta (sustituyen a Ninjo) y comentarios para el lead magnet.
    if (!ninjoListo()) {
      try { informe.dms = await syncDMs(100000); } catch (e) { informe.dms = { error: e instanceof Error ? e.message : String(e) }; }
      try { informe.comentarios = await syncComentarios(45, 30000); } catch (e) { informe.comentarios = { error: e instanceof Error ? e.message : String(e) }; }
    }
    if (completo) { try { informe.embudo = await syncEmbudo(Math.min(400, Math.max(7, diasEmbudo))); } catch (e) { informe.embudo = { error: e instanceof Error ? e.message : String(e) }; } }
    if (completo && !ninjoListo()) { try { informe.agendas_origen = await syncOrigenAgendas(); } catch (e) { informe.agendas_origen = { error: e instanceof Error ? e.message : String(e) }; } }
    if (completo && !ninjoListo()) { try { informe.plantillas = await syncPlantillas(); } catch (e) { informe.plantillas = { error: e instanceof Error ? e.message : String(e) }; } }
    informe.ok = true;
  } catch (e) {
    informe.ok = false;
    informe.error = e instanceof Error ? e.message : String(e);
  }
  informe.fin = new Date().toISOString();
  try {
    const registro = await leer<Record<string, unknown>[]>("registro", []);
    registro.unshift(informe);
    await guardar("registro", registro.slice(0, 60));
  } catch {}
  return informe;
}

// ---------- Estudio de los primeros mensajes (bienvenidas y mensajes a seguidoras) ----------
// Agrupa cada plantilla por su texto (con el nombre de la persona sustituido por {n}) y mide cuántas responden,
// a qué hora se envían, si el seguimiento sin respuesta funciona y qué contesta la gente. Solo para diagnóstico.
const horaMadrid = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false, weekday: "short" });
function plantilla(texto: string): string {
  const t = texto.replace(/\s+/g, " ").trim().split(" ");
  return t.map((w, i) => (i > 0 && /^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]+[,.!?]*$/.test(w) && !/[.!?]$/.test(t[i - 1]) ? `{n}${w.match(/[,.!?]*$/)?.[0] || ""}` : w)).join(" ");
}
export async function estudioAperturas(dias = 30) {
  const hoy = diaMadrid(new Date());
  const desde = sumarDias(hoy, -dias);
  const base = { has_agent: "any", channel: "INSTAGRAM", sort_by: "first_message_at", limit: 100, last_message_after: `${desde}T00:00:00${offsetMadrid(desde)}` };
  type Pagina = { conversations: Conversacion[]; total_pages: number };
  const buscar = (page: number) => ninjoHerramienta<Pagina>("search_conversations", { ...base, page });
  const p1 = await buscar(1);
  const resto = await enParalelo(Array.from({ length: Math.max(0, (p1.total_pages || 1) - 1) }, (_, i) => i + 2), 4, (page) => buscar(page));
  const convs = new Map<string, Conversacion>();
  [p1, ...resto].forEach((p) => (p.conversations || []).forEach((c) => convs.set(c.conversation_id, c)));

  type Est = { enviados: number; responden: number; minutos: number[] };
  const nuevo = (): Est => ({ enviados: 0, responden: 0, minutos: [] });
  const variantes: Record<string, Record<string, Est & { ejemplo: string; largo: number; franjas: Record<string, Est>; primero: string; ultimo: string }>> = { b: {}, s: {} };
  const franja = (h: number) => (h < 10 ? "06-09" : h < 14 ? "10-13" : h < 19 ? "14-18" : "19-23");
  const porHora: Record<string, Record<string, Est>> = { b: {}, s: {} };
  const porDiaSemana: Record<string, Record<string, Est>> = { b: {}, s: {} };
  const seguimiento: Record<string, { sin_respuesta: number; con_seguimiento: number; responden_tras_seguimiento: number; textos: Record<string, number> }> = { b: { sin_respuesta: 0, con_seguimiento: 0, responden_tras_seguimiento: 0, textos: {} }, s: { sin_respuesta: 0, con_seguimiento: 0, responden_tras_seguimiento: 0, textos: {} } };
  const respuestas: Record<string, string[]> = { b: [], s: [] };
  // Hora real de envío y de respuesta, y comparación dentro del mismo día.
  type Cruce = { enviados: number; responden: number; minutos: number[]; horaResp: Record<string, number> };
  const porEnvio: Record<string, Record<string, Cruce>> = { b: {}, s: {} };
  const porDia: Record<string, Record<string, Record<string, { enviados: number; responden: number }>>> = { b: {}, s: {} };
  const despuesDeResponder: Record<string, { siguiente_setter: string; segunda_respuesta: boolean }[]> = { b: [], s: [] };
  convs.forEach((c) => {
    const msgs = (c.messages || []).filter((m) => m.sent_at && m.status !== "FAILED").sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
    msgs.forEach((m, i) => {
      if (m.direction !== "OUTBOUND") return;
      const t = tipoApertura(m.content || "");
      if (t !== "b" && t !== "s") return;
      if (diaMadrid(String(m.sent_at)) < desde) return;
      // Solo la primera apertura de cada conversación (las repeticiones cuentan como seguimiento).
      if (msgs.slice(0, i).some((x) => x.direction === "OUTBOUND" && tipoApertura(x.content || "") === t)) return;
      const tras = msgs.slice(i + 1);
      const iResp = tras.findIndex((x) => x.direction === "INBOUND" && x.type !== "COMMENT");
      const resp = iResp >= 0 ? tras[iResp] : null;
      const minutos = resp ? Math.round((new Date(String(resp.sent_at)).getTime() - new Date(String(m.sent_at)).getTime()) / 60000) : null;
      const k = plantilla(m.content || "");
      const v = (variantes[t][k] ||= { ...nuevo(), ejemplo: k, largo: (m.content || "").length, franjas: {}, primero: String(m.sent_at), ultimo: String(m.sent_at) });
      if (String(m.sent_at) < v.primero) v.primero = String(m.sent_at); if (String(m.sent_at) > v.ultimo) v.ultimo = String(m.sent_at);
      const partes = horaMadrid.formatToParts(new Date(String(m.sent_at)));
      const hora = partes.find((x) => x.type === "hour")?.value || "?";
      const dsem = partes.find((x) => x.type === "weekday")?.value || "?";
      const h = (porHora[t][hora] ||= nuevo()), d = (porDiaSemana[t][dsem] ||= nuevo());
      const fr = (v.franjas[franja(Number(hora))] ||= nuevo());
      const fe = franja(Number(hora));
      const cx = (porEnvio[t][fe] ||= { enviados: 0, responden: 0, minutos: [], horaResp: {} });
      cx.enviados++;
      if (resp) {
        cx.responden++; if (minutos != null) cx.minutos.push(minutos);
        const hr = horaMadrid.formatToParts(new Date(String(resp.sent_at))).find((x) => x.type === "hour")?.value || "?";
        cx.horaResp[hr] = (cx.horaResp[hr] || 0) + 1;
      }
      const dd = diaMadrid(String(m.sent_at));
      const pd = ((porDia[t][dd] ||= {})[fe] ||= { enviados: 0, responden: 0 });
      pd.enviados++; if (resp) pd.responden++;
      [v, h, d, fr].forEach((x) => { x.enviados++; if (resp) { x.responden++; if (minutos != null) x.minutos.push(minutos); } });
      // Mensajes del setter antes de la primera respuesta (seguimientos).
      const previos = (iResp >= 0 ? tras.slice(0, iResp) : tras).filter((x) => x.direction === "OUTBOUND");
      const sg = seguimiento[t];
      if (previos.length) {
        sg.con_seguimiento++;
        const pk = plantilla(previos[0].content || "").slice(0, 160);
        sg.textos[pk] = (sg.textos[pk] || 0) + 1;
        if (resp) sg.responden_tras_seguimiento++;
      }
      if (!resp) sg.sin_respuesta++;
      if (resp && respuestas[t].length < 60) respuestas[t].push(String(resp.content || `[${resp.type}]`).replace(/\s+/g, " ").slice(0, 140));
      if (resp && despuesDeResponder[t].length < 40) {
        const resto2 = tras.slice(iResp + 1);
        const sig = resto2.find((x) => x.direction === "OUTBOUND");
        const iSig = sig ? resto2.indexOf(sig) : -1;
        despuesDeResponder[t].push({ siguiente_setter: String(sig?.content || "").replace(/\s+/g, " ").slice(0, 220), segunda_respuesta: iSig >= 0 && resto2.slice(iSig + 1).some((x) => x.direction === "INBOUND") });
      }
    });
  });
  const res = (e: Est) => ({ enviados: e.enviados, responden: e.responden, tasa: e.enviados ? Math.round((1000 * e.responden) / e.enviados) / 10 : null, mediana_min: e.minutos.length ? e.minutos.sort((a, b) => a - b)[Math.floor(e.minutos.length / 2)] : null });
  const out = (t: "b" | "s") => ({
    variantes: Object.values(variantes[t]).sort((a, b) => b.enviados - a.enviados).slice(0, 15).map((v) => ({ texto: v.ejemplo, largo: v.largo, ...res(v), desde: diaMadrid(v.primero), hasta: diaMadrid(v.ultimo), franjas: Object.fromEntries(Object.entries(v.franjas).sort().map(([k, x]) => [k, res(x)])) })),
    por_hora: Object.fromEntries(Object.entries(porHora[t]).sort().map(([k, v]) => [k, res(v)])),
    por_dia_semana: Object.fromEntries(Object.entries(porDiaSemana[t]).map(([k, v]) => [k, res(v)])),
    seguimiento: { ...seguimiento[t], textos: Object.entries(seguimiento[t].textos).sort((a, b) => b[1] - a[1]).slice(0, 6) },
    primeras_respuestas: respuestas[t],
    despues_de_responder: despuesDeResponder[t],
    por_franja_de_envio: Object.fromEntries(Object.entries(porEnvio[t]).sort().map(([k, c]) => {
      const m = c.minutos.slice().sort((a, b) => a - b);
      return [k, { enviados: c.enviados, responden: c.responden, tasa: c.enviados ? Math.round((1000 * c.responden) / c.enviados) / 10 : null,
        mediana_minutos_en_responder: m.length ? m[Math.floor(m.length / 2)] : null, hora_de_la_respuesta: Object.fromEntries(Object.entries(c.horaResp).sort()) }];
    })),
    por_dia: porDia[t],
  });
  return { desde, conversaciones: convs.size, bienvenidas: out("b"), a_seguidoras: out("s") };
}

// ---------- Conversaciones anonimizadas para el analista nocturno ----------
// paso "responden": aperturas con y sin respuesta · "final": respondieron pero no llegaron a la oferta de llamada ·
// "llegan": llegaron al final (para comparar). Sin nombres de usuario, correos, teléfonos ni enlaces personales.
type ConvConUsuario = Conversacion & { contact_username?: string | null };
function anonimizar(texto: string, usuario?: string | null): string {
  let t = String(texto || "");
  if (usuario) t = t.split(usuario).join("[usuario]");
  return t
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[correo]")
    .replace(/\+?\d[\d\s-]{7,}\d/g, "[teléfono]")
    .replace(/@[\w.]{2,30}/g, "@[cuenta]")
    .replace(/https?:\/\/\S+/g, (u) => (/instagram\.com\/(p|reel)\//.test(u) ? u : "[enlace]"))
    .slice(0, 900);
}
export async function conversacionesParaEstudio(paso: "responden" | "final" | "llegan", dias = 14, n = 30) {
  const hoy = diaMadrid(new Date());
  const desde = sumarDias(hoy, -dias);
  let convs: ConvConUsuario[]; let final: Set<string>;
  if (ninjoListo()) {
    const base = { has_agent: "any", channel: "INSTAGRAM", sort_by: "first_message_at", limit: 100, first_message_after: `${desde}T00:00:00${offsetMadrid(desde)}` };
    type Pagina = { conversations: ConvConUsuario[]; total_pages: number };
    const p1 = await ninjoHerramienta<Pagina>("search_conversations", { ...base, page: 1 });
    const paginas = Math.min(6, p1.total_pages || 1);
    const resto = await enParalelo(Array.from({ length: paginas - 1 }, (_, i) => i + 2), 4, (page) => ninjoHerramienta<Pagina>("search_conversations", { ...base, page }));
    convs = [p1, ...resto].flatMap((p) => p.conversations || []);
    final = await idsContactos({ id: "booking_data_requested", value: "true" }, sumarDias(hoy, -(dias + 40)), sumarDias(hoy, 1));
  } else {
    // DMs de Meta: conversaciones que empezaron desde `desde`; "llega al final" = recibió la oferta de llamada.
    const desdeIso = new Date(`${desde}T00:00:00${offsetMadrid(desde)}`).toISOString();
    convs = (await conversacionesMeta(desde)).filter((c) => String(c.messages?.[0]?.sent_at || "") >= desdeIso)
      .sort((a, b) => String(b.messages?.[0]?.sent_at).localeCompare(String(a.messages?.[0]?.sent_at)));
    final = new Set(convs.filter((c) => (c.messages || []).some((m) => m.direction === "OUTBOUND" && OFERTA.test(sinAcentosTxt(m.content || "")) && !NO_OFERTA.test(sinAcentosTxt(m.content || "")))).map((c) => c.contact_id));
  }
  const responde = (c: Conversacion) => (c.messages || []).some((m) => m.direction === "INBOUND" && m.type !== "COMMENT" && m.status !== "FAILED");
  const nInbound = (c: Conversacion) => (c.messages || []).filter((m) => m.direction === "INBOUND" && m.type !== "COMMENT").length;
  const conApertura = (c: Conversacion) => (c.messages || []).some((m) => m.direction === "OUTBOUND" && tipoApertura(m.content || ""));
  let elegidas: (ConvConUsuario & { grupo: string })[] = [];
  if (paso === "responden") {
    const ap = convs.filter(conApertura);
    elegidas = [...ap.filter(responde).slice(0, Math.ceil(n / 2)).map((c) => ({ ...c, grupo: "respondió" })), ...ap.filter((c) => !responde(c)).slice(0, Math.floor(n / 2)).map((c) => ({ ...c, grupo: "no respondió" }))];
  } else if (paso === "final") {
    elegidas = convs.filter((c) => responde(c) && !final.has(c.contact_id)).sort((a, b) => nInbound(b) - nInbound(a)).slice(0, n).map((c) => ({ ...c, grupo: "respondió pero no llegó al final" }));
  } else {
    elegidas = convs.filter((c) => final.has(c.contact_id)).slice(0, n).map((c) => ({ ...c, grupo: "llegó al final" }));
  }
  return {
    paso, desde, revisadas: convs.length, total_que_cumplen: elegidas.length,
    conversaciones: elegidas.map((c, i) => {
      const msgs = (c.messages || []).filter((m) => m.sent_at).sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
      const t0 = msgs.length ? new Date(String(msgs[0].sent_at)).getTime() : 0;
      return {
        n: i + 1, grupo: c.grupo,
        mensajes: msgs.slice(0, 40).map((m) => ({
          de: m.direction === "INBOUND" ? "persona" : !m.author ? "setter" : m.author === "automation" ? "setter humano" : m.author === "agent" || m.author === "ai" ? "setter IA" : `setter (${m.author})`,
          min: Math.round((new Date(String(m.sent_at)).getTime() - t0) / 60000),
          tipo: m.type && m.type !== "TEXT" ? m.type : undefined, fallido: m.status === "FAILED" || undefined,
          texto: anonimizar(m.content || "", c.contact_username),
        })),
      };
    }),
  };
}

// Configuración del setter (prompt y ajustes), para que el analista proponga cambios sobre lo que hay.
export async function configuracionSetter() {
  const textos = await ninjoHerramientaTextos("get_agent_config", { agent_id: AGENTE });
  const bloques = textos.map((t) => { try { return JSON.parse(t); } catch { return t; } });
  const total = JSON.stringify(bloques);
  return total.length > 120000 ? { recortado: true, bloques: total.slice(0, 120000) } : { bloques };
}

// Diagnóstico de la detección de ofertas: compara con la marca de Ninjo (booking_data_requested). Textos recortados, sin nombres.
export async function revisarOfertas(dias = 30) {
  const hoy = diaMadrid(new Date()); const desde = sumarDias(hoy, -dias);
  type Pagina = { conversations: Conversacion[]; total_pages: number };
  const base = { has_agent: "any", channel: "INSTAGRAM", sort_by: "first_message_at", limit: 100, last_message_after: `${desde}T00:00:00${offsetMadrid(desde)}` };
  const p1 = await ninjoHerramienta<Pagina>("search_conversations", { ...base, page: 1 });
  const resto = await enParalelo(Array.from({ length: Math.max(0, (p1.total_pages || 1) - 1) }, (_, i) => i + 2), 4, (page) => ninjoHerramienta<Pagina>("search_conversations", { ...base, page }));
  const convs = [p1, ...resto].flatMap((p) => p.conversations || []);
  const final = await idsContactos({ id: "booking_data_requested", value: "true" }, sumarDias(hoy, -(dias + 200)), sumarDias(hoy, 1));
  const limpiar = (t: string) => String(t || "").replace(/\S+@\S+/g, "[correo]").replace(/\+?\d[\d\s]{7,}/g, "[tel]").replace(/\s+/g, " ").slice(0, 170);
  const soloNuestra: string[] = [], soloNinjo: string[][] = [];
  convs.forEach((c) => {
    const ms = (c.messages || []).filter((m) => m.sent_at && m.status !== "FAILED" && m.type !== "COMMENT").sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
    const of = ms.find((m) => m.direction === "OUTBOUND" && OFERTA.test(sinAcentosTxt(m.content || "")) && !NO_OFERTA.test(sinAcentosTxt(m.content || "")));
    if (of && !final.has(c.contact_id) && soloNuestra.length < 25 && !/asesoria personalizada/.test(sinAcentosTxt(of.content || ""))) soloNuestra.push(limpiar(of.content || ""));
    if (!of && final.has(c.contact_id) && soloNinjo.length < 15) soloNinjo.push(ms.filter((m) => m.direction === "OUTBOUND").slice(-4).map((m) => limpiar(m.content || "")));
  });
  return { conversaciones: convs.length, marca_ninjo: final.size, soloNuestra, soloNinjo };
}

// ---------- Atribución de ventas a la conversación de Instagram ----------
// Enlaza cada venta con su conversación (correo o teléfono escrito en el DM, agenda con su usuario/correo/teléfono, o nombre)
// y clasifica cómo empezó esa conversación: bienvenida (seguidor nuevo), outbound (le escribimos primero) o inbound (escribió ella).
const COBRADA = new Set(["APPROVED", "COMPLETE", "PAID"]);
const GRUPO: Record<string, string> = { bienvenida: "Bienvenida", saludo: "Outbound", historia: "Outbound", mensaje: "Inbound", palabra: "Inbound", leadmagnet: "Inbound", comentario: "Inbound" };
export async function atribucionVentas(desde: string) {
  const convs = await conversacionesMeta("2024-01-01");
  const [ventas, manuales, excluidas, agendas, recorridos] = await Promise.all([
    leer<(Venta & { agendaId?: string })[]>("ventas", []), leer<(Venta & { agendaId?: string })[]>("ventas_manuales", []), leer<Record<string, unknown>>("ventas_excluidas", {}),
    leer<{ id: string; contacto: string; email?: string; telefono?: string; instagram?: string; nombre?: string; reservada: string; fecha: string; estado: string }[]>("agendas", []),
    leer<Record<string, { origen: string; entrada: string; u?: string }>>("recorridos", {}),
  ]);
  const norm = (t?: string) => sinAcentosTxt(String(t || "")).replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
  const tel9 = (t?: string) => String(t || "").replace(/\D/g, "").slice(-9);
  const porEmail = new Map<string, Conversacion>(), porTel = new Map<string, Conversacion>(), porUsuario = new Map<string, Conversacion>();
  for (const c of convs) {
    if (c.contact_username) porUsuario.set(c.contact_username.toLowerCase(), c);
    for (const m of c.messages || []) {
      const t = String(m.content || "");
      (t.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).forEach((e) => { const k = e.toLowerCase().replace(/\.$/, ""); if (!porEmail.has(k) || m.direction === "INBOUND") porEmail.set(k, c); });
      (t.match(/\+?\d[\d\s.-]{7,}\d/g) || []).forEach((p) => { const k = tel9(p); if (k.length === 9 && m.direction === "INBOUND") porTel.set(k, c); });
    }
  }
  const origenDe = (c: Conversacion) => {
    const r = clasificar(c);
    const msgs = (c.messages || []).slice().sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
    let origen = r?.origen || "";
    const m0 = msgs[0];
    if (m0?.direction === "OUTBOUND" && tipoApertura(m0.content || "") === "b") origen = "bienvenida";
    return { origen, inicio: String(m0?.sent_at || ""), primer: String(m0?.content || "").replace(/\s+/g, " ").slice(0, 80) };
  };
  const todas = [...ventas, ...manuales].filter((v) => COBRADA.has(v.estado) && !excluidas[v.id] && diaMadrid(v.fecha) >= desde);
  const salida = todas.sort((a, b) => a.fecha.localeCompare(b.fecha)).map((v) => {
    const email = String(v.email || "").toLowerCase();
    const agPorId = v.agendaId ? agendas.find((a) => a.id === v.agendaId) : undefined;
    const agPorEmail = email ? agendas.find((a) => String(a.email || "").toLowerCase() === email) : undefined;
    const agPorNombre = norm(v.nombre).length > 5 ? agendas.find((a) => norm(a.nombre) === norm(v.nombre)) : undefined;
    const ag = agPorId || agPorEmail || agPorNombre;
    let c: Conversacion | undefined; let enlace = "";
    if (email && porEmail.get(email)) { c = porEmail.get(email); enlace = "correo escrito en el DM"; }
    else if (ag?.instagram && porUsuario.get(ag.instagram.toLowerCase().replace(/^@/, ""))) { c = porUsuario.get(ag.instagram.toLowerCase().replace(/^@/, "")); enlace = `agenda (${agPorId ? "venta manual" : agPorEmail ? "correo" : "nombre"}) → usuario de Instagram`; }
    else if (ag?.email && porEmail.get(String(ag.email).toLowerCase())) { c = porEmail.get(String(ag.email).toLowerCase()); enlace = "agenda → correo escrito en el DM"; }
    else if (ag?.telefono && porTel.get(tel9(ag.telefono))) { c = porTel.get(tel9(ag.telefono)); enlace = "agenda → teléfono escrito en el DM"; }
    let origen = "", inicio = "", primer = "";
    let reactivacion: { fecha: string; quien: string; texto: string } | undefined;
    if (c) {
      ({ origen, inicio, primer } = origenDe(c));
      // Si la conversación estuvo parada 21 días o más antes de la venta, quién la volvió a abrir.
      const ms = (c.messages || []).filter((m) => m.type !== "COMMENT" && String(m.sent_at) <= v.fecha).sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
      for (let i = ms.length - 1; i > 0; i--) {
        if (new Date(String(ms[i].sent_at)).getTime() - new Date(String(ms[i - 1].sent_at)).getTime() >= 21 * 864e5) {
          const t = tipoApertura(ms[i].content || "");
          reactivacion = { fecha: diaMadrid(String(ms[i].sent_at)), quien: ms[i].direction === "INBOUND" ? "ella (inbound)" : `nosotros (outbound${t === "s" ? ", mensaje a seguidora" : t === "h" ? ", reacción a historia" : t === "b" ? ", bienvenida" : ""})`, texto: String(ms[i].content || `[${ms[i].type}]`).replace(/\s+/g, " ").slice(0, 70) };
          break;
        }
      }
    }
    else if (ag && recorridos[ag.contacto]) { origen = recorridos[ag.contacto].origen; inicio = recorridos[ag.contacto].entrada; enlace = "agenda → recorrido guardado de Ninjo"; }
    const dias = inicio ? Math.round((new Date(v.fecha).getTime() - new Date(inicio).getTime()) / 864e5) : null;
    return { fecha: diaMadrid(v.fecha), importe: v.importe, producto: String(v.producto || "").slice(0, 50), fuente: v.fuente, agenda: Boolean(ag), agenda_reservada: ag ? diaMadrid(ag.reservada) : undefined,
      enlace: enlace || (ag ? "tiene agenda, sin conversación encontrada" : "sin conversación ni agenda"), origen: origen || "—", grupo: GRUPO[origen] || "Sin conversación de Instagram",
      cid: c?.conversation_id, reactivacion, persona: email ? createHash("sha256").update(email).digest("hex").slice(0, 8) : undefined,
      inicio_conversacion: inicio ? diaMadrid(inicio) : undefined, dias_desde_primer_dm: dias, primer_mensaje: primer || undefined, u: c?.contact_username || ag?.instagram || undefined };
  });
  return { desde, ventas: salida };
}

// ---------- Estudio de mensajes de apertura con los DMs de Meta ----------
// Cada apertura (bienvenida, mensaje a seguidora, reacción a historia, otros): si responde en 7 días, cuánto tarda,
// y si esa conversación llega después a oferta de llamada, datos y compra. Por tipo, semana, franja, día, plantilla y seguimiento.
const NOMBRE_AP: Record<string, string> = { b: "Bienvenida (seguidora nueva)", s: "Mensaje a seguidora que ya nos seguía", h: "Reacción a historia", o: "Otros" };
export async function estudioAperturasMeta(desde: string) {
  const convs = await conversacionesMeta("2024-01-01");
  const { ventas } = await atribucionVentas(desde);
  // Ventas de cada conversación (solo cuentan las posteriores a la apertura).
  const vendidas = new Map<string, { fecha: string; importe: number }[]>();
  ventas.forEach((v) => { if (v.cid) { const l = vendidas.get(v.cid) || []; l.push({ fecha: v.fecha, importe: Number(v.importe || 0) }); vendidas.set(v.cid, l); } });
  const desdeIso = new Date(`${desde}T00:00:00${offsetMadrid(desde)}`).toISOString();
  const corte = new Date(Date.now() - 2 * 864e5).toISOString(); // las de los 2 últimos días aún no se cuentan
  const semanaDe = (d: string) => sumarDias(desde, Math.floor((Date.parse(`${d}T12:00:00Z`) - Date.parse(`${desde}T12:00:00Z`)) / (7 * 864e5)) * 7);
  const fmtH = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false, weekday: "short" });
  type Ag = { n: number; resp: number; horas: number[]; oferta: number; datos: number; ventas: number; euros: number };
  const nuevo = (): Ag => ({ n: 0, resp: 0, horas: [], oferta: 0, datos: 0, ventas: 0, euros: 0 });
  const grupos: Record<string, Record<string, Ag>> = { tipo: {}, semana: {}, franja: {}, dia: {}, plantilla: {}, seguimiento: {} };
  const sumar = (g: string, k: string, x: { resp: boolean; h: number | null; oferta: boolean; datos: boolean; venta: number }) => {
    const a = (grupos[g][k] ||= nuevo());
    a.n++; if (x.resp) { a.resp++; if (x.h != null) a.horas.push(x.h); } if (x.oferta) a.oferta++; if (x.datos) a.datos++; if (x.venta) { a.ventas++; a.euros += x.venta; }
  };
  for (const c of convs) {
    const ms = (c.messages || []).filter((m) => m.type !== "COMMENT" && m.sent_at).sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
    let yaContada = false;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      if (m.direction !== "OUTBOUND") continue;
      const t = tipoApertura(m.content || "");
      if (!t) continue;
      const ts = String(m.sent_at);
      if (ts < desdeIso || ts > corte) continue;
      const lim = new Date(new Date(ts).getTime() + 7 * 864e5).toISOString();
      const r = ms.slice(i + 1).find((x) => x.direction === "INBOUND" && String(x.sent_at) <= lim);
      const despues = ms.slice(i + 1);
      const ofertaM = despues.find((x) => x.direction === "OUTBOUND" && OFERTA.test(sinAcentosTxt(x.content || "")) && !NO_OFERTA.test(sinAcentosTxt(x.content || "")));
      const datos = Boolean(ofertaM) && despues.some((x) => x.direction === "INBOUND" && String(x.sent_at) > String(ofertaM?.sent_at) && /@[a-z0-9-]+\.|(\+?\d[\d\s]{8,})/i.test(String(x.content || "")));
      const venta = !yaContada ? (vendidas.get(c.conversation_id) || []).filter((v) => v.fecha >= diaMadrid(ts)).reduce((t, v) => t + v.importe, 0) : 0;
      const x = { resp: Boolean(r), h: r ? (new Date(String(r.sent_at)).getTime() - new Date(ts).getTime()) / 36e5 : null, oferta: Boolean(ofertaM), datos, venta };
      const [wd, hh] = fmtH.format(new Date(ts)).split(" ");
      const h = Number(hh);
      const franja = h < 6 ? "00-05" : h < 10 ? "06-09" : h < 14 ? "10-13" : h < 17 ? "14-16" : h < 20 ? "17-19" : "20-23";
      sumar("tipo", t, x); sumar("semana", `${t}|${semanaDe(diaMadrid(ts))}`, x); sumar("franja", `${t}|${franja}`, x); sumar("dia", `${t}|${wd.replace(",", "")}`, x);
      sumar("plantilla", `${t}|${plantilla(m.content || "").slice(0, 160)}`, x);
      // Seguimiento: la primera apertura sin respuesta en 2 días, ¿le escribimos otra vez y respondió entonces?
      if (!yaContada) {
        const sin2 = !ms.slice(i + 1).some((y) => y.direction === "INBOUND" && new Date(String(y.sent_at)).getTime() - new Date(ts).getTime() < 2 * 864e5);
        if (sin2) {
          const seg = ms.slice(i + 1).find((y) => y.direction === "OUTBOUND" && new Date(String(y.sent_at)).getTime() - new Date(ts).getTime() >= 6 * 36e5 && new Date(String(y.sent_at)).getTime() - new Date(ts).getTime() < 10 * 864e5);
          const respTras = seg ? ms.some((y) => y.direction === "INBOUND" && String(y.sent_at) > String(seg.sent_at) && new Date(String(y.sent_at)).getTime() - new Date(String(seg.sent_at)).getTime() < 7 * 864e5) : ms.some((y) => y.direction === "INBOUND" && String(y.sent_at) > ts && new Date(String(y.sent_at)).getTime() - new Date(ts).getTime() < 9 * 864e5);
          sumar("seguimiento", `${t}|${seg ? "con seguimiento" : "sin seguimiento"}`, { resp: respTras, h: null, oferta: false, datos: false, venta: 0 });
        }
      }
      yaContada = true;
    }
  }
  const med = (v: number[]) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)] * 10) / 10; };
  const salida = (g: Record<string, Ag>, min = 1) => Object.entries(g).filter(([, a]) => a.n >= min).map(([k, a]) => ({ k, n: a.n, resp: a.resp, pct_resp: Math.round((1000 * a.resp) / a.n) / 10, horas_med: med(a.horas), oferta: a.oferta, datos: a.datos, ventas: a.ventas, euros: Math.round(a.euros) }));
  return { desde, nombres: NOMBRE_AP, tipo: salida(grupos.tipo), semana: salida(grupos.semana), franja: salida(grupos.franja), dia: salida(grupos.dia), seguimiento: salida(grupos.seguimiento), plantilla: salida(grupos.plantilla, 10).sort((a, b) => b.n - a.n).slice(0, 40) };
}
