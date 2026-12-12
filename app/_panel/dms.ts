// Mensajes directos de Instagram leídos de Meta (API de conversaciones) con el token de la página.
// Sustituye a Ninjo como fuente de conversaciones: vale para cualquier setter (The Collie, manual…).
import { tokenPagina } from "./meta";

const BASE = `https://graph.facebook.com/${process.env.META_API_VERSION || "v26.0"}`;

export async function grafoPagina<T>(ruta: string, params: Record<string, string>, tk: string): Promise<T> {
  const url = ruta.startsWith("http") ? new URL(ruta) : new URL(`${BASE}/${ruta}`);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  url.searchParams.set("access_token", tk);
  const r = await fetch(url, { cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as T & { error?: { message?: string; code?: number } };
  if (!r.ok || j.error) throw new Error(`Meta: ${String(j.error?.message || r.status).replace(/EAA[A-Za-z0-9]{10,}/g, "[token]")}`);
  return j;
}

export const CAMPOS_MSG = "id,created_time,from,to,message,attachments{mime_type,image_data,video_data,file_url,name},story,reply_to,is_unsupported,shares{link,name}";

// Diagnóstico: estructura de unas pocas conversaciones (textos recortados).
export async function muestraDMs(n = 3) {
  const tp = await tokenPagina();
  if (!tp) throw new Error("Sin token de página");
  const r = await grafoPagina<{ data: { id: string; updated_time: string; participants?: { data: { id: string; username?: string }[] }; messages?: { data: Record<string, unknown>[]; paging?: unknown } }[] }>(
    `${tp.pagina}/conversations`, { platform: "instagram", fields: `id,updated_time,participants,messages.limit(20){${CAMPOS_MSG}}`, limit: String(n) }, tp.token);
  return (r.data || []).map((c) => ({
    updated: c.updated_time, participantes: (c.participants?.data || []).map((p) => (p.id === tp.ig ? "NOSOTROS" : "persona")),
    n: c.messages?.data?.length, hay_mas: Boolean(c.messages?.paging && JSON.stringify(c.messages.paging).includes("next")),
    mensajes: (c.messages?.data || []).slice(0, 8).map((m) => ({ ...Object.fromEntries(Object.entries(m).filter(([k]) => !["from", "to", "message", "id"].includes(k)).map(([k, v]) => [k, JSON.stringify(v).slice(0, 160)])), de: (m.from as { id?: string })?.id === tp.ig ? "NOSOTROS" : "persona", texto: String(m.message || "").slice(0, 50) })),
  }));
}

// Diagnóstico: hasta qué fecha deja Meta paginar conversaciones y cuántas hay por día.
export async function sondeoDMs(maxPaginas = 40) {
  const tp = await tokenPagina();
  if (!tp) throw new Error("Sin token de página");
  let url: string | null = `${tp.pagina}/conversations`;
  let params: Record<string, string> = { platform: "instagram", fields: "id,updated_time", limit: "100" };
  const porDia: Record<string, number> = {}; let n = 0, paginas = 0, ultima = "", error = "";
  const t0 = Date.now();
  while (url && paginas < maxPaginas) {
    try {
      const r: { data: { updated_time: string }[]; paging?: { next?: string } } = await grafoPagina(url, params, tp.token);
      paginas++; params = {};
      for (const c of r.data || []) { n++; ultima = c.updated_time; const d = c.updated_time.slice(0, 10); porDia[d] = (porDia[d] || 0) + 1; }
      url = r.paging?.next ? r.paging.next.replace(/access_token=[^&]+&?/, "") : null;
    } catch (e) { error = String(e); break; }
  }
  return { n, paginas, mas: Boolean(url), ultima, segundos: Math.round((Date.now() - t0) / 1000), error, porDia };
}

// ---------- Copia local de los DMs (blob "dms") ----------
// Cada conversación: id, persona (id y usuario), última actividad y sus mensajes (texto recortado).
// Cada hora se leen las conversaciones con actividad nueva; con tiempo de sobra se sigue rellenando hacia atrás.
export type MsgDM = { id: string; t: string; o: 0 | 1; x?: string; k?: string };
export type ConvDM = { id: string; pid: string; u: string; upd: string; msgs: MsgDM[]; completo?: boolean };
export type ComentarioIG = { u: string; t: string; x: string; p: string };
type EstadoDM = { tope?: string; next?: string | null; hasta?: string; objetivo?: string; leido?: string; error?: string };
type RawMsg = { id: string; created_time: string; from?: { id: string }; message?: string; attachments?: unknown; story?: { mention?: unknown; reply_to?: unknown }; shares?: unknown; is_unsupported?: boolean };
type RawConv = { id: string; updated_time: string; participants?: { data: { id: string; username?: string }[] }; messages?: { data: RawMsg[]; paging?: { cursors?: { after?: string }; next?: string } } };
const CAMPOS_MIN = "id,created_time,from,message,attachments{mime_type},story,shares{link},is_unsupported";

function aMsg(m: RawMsg, ig?: string): MsgDM {
  const k = m.story ? (m.story.mention ? "STORY_MENTION" : "STORY_REPLY") : m.shares ? "SHARE" : m.attachments ? "MEDIA" : m.is_unsupported ? "UNSUPPORTED" : "";
  const o: MsgDM = { id: m.id, t: new Date(m.created_time).toISOString(), o: m.from?.id === ig ? 1 : 0 };
  if (m.message) o.x = m.message.slice(0, 900);
  if (k) o.k = k;
  return o;
}
const diaAtras = (n: number) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

export async function syncDMs(presupuestoMs = 120000, objetivo?: string): Promise<Record<string, unknown>> {
  const t0 = Date.now();
  const queda = () => presupuestoMs - (Date.now() - t0);
  const tp = await tokenPagina();
  if (!tp) throw new Error("Sin token de página de Meta");
  const ig = tp.ig;
  const { leer, guardar, marcarSync } = await import("./store");
  const cache = await leer<Record<string, ConvDM>>("dms", {});
  const est = await leer<EstadoDM>("dms_estado", {});
  // Hasta dónde rellenar hacia atrás (por defecto 45 días).
  const meta = objetivo || est.objetivo || diaAtras(45);
  // Si se pide ir más atrás que antes, el relleno vuelve a empezar desde arriba (lo ya guardado y sin cambios se salta).
  if (!est.objetivo || meta < est.objetivo) { est.objetivo = meta; if (est.next === null) est.next = undefined; }
  const campos = `id,updated_time,participants,messages.limit(50){${CAMPOS_MIN}}`;
  let nuevas = 0, actualizadas = 0, paginas = 0, mensajesExtra = 0;

  const procesar = async (c: RawConv) => {
    const persona = (c.participants?.data || []).find((p) => p.id !== ig);
    const recibidos = (c.messages?.data || []).map((m) => aMsg(m, ig));
    const prev = cache[c.id];
    const porId = new Map<string, MsgDM>((prev?.msgs || []).map((m) => [m.id, m]));
    recibidos.forEach((m) => porId.set(m.id, m));
    const masNuevoPrev = prev?.msgs?.length ? prev.msgs[prev.msgs.length - 1].t : "";
    let after = c.messages?.paging?.next ? c.messages?.paging?.cursors?.after : undefined;
    let masViejo = recibidos.length ? recibidos[recibidos.length - 1].t : "";
    let extra = 0;
    // Faltan mensajes más antiguos: conversación nueva (hasta 300 mensajes) o hueco desde la última lectura.
    while (after && extra < 6 && queda() > 15000 && (!prev || !prev.completo || masViejo > masNuevoPrev)) {
      if (prev && prev.completo && masViejo <= masNuevoPrev) break;
      const r = await grafoPagina<{ data: RawMsg[]; paging?: { cursors?: { after?: string }; next?: string } }>(`${c.id}/messages`, { fields: CAMPOS_MIN, limit: "50", after }, tp.token);
      (r.data || []).forEach((m) => { const x = aMsg(m, ig); porId.set(x.id, x); masViejo = x.t; });
      after = r.paging?.next ? r.paging?.cursors?.after : undefined;
      extra++; mensajesExtra += (r.data || []).length;
    }
    const msgs = Array.from(porId.values()).sort((a, b) => a.t.localeCompare(b.t));
    // Con más de 300 mensajes se da por leída (no se vuelve a intentar en cada pasada).
    cache[c.id] = { id: c.id, pid: persona?.id || prev?.pid || "", u: persona?.username || prev?.u || "", upd: c.updated_time, msgs, completo: !after || Boolean(prev?.completo) || extra >= 6 };
    if (prev) actualizadas++; else nuevas++;
  };

  const leerPagina = async (url: string, params: Record<string, string>) => {
    const r = await grafoPagina<{ data: RawConv[]; paging?: { next?: string; cursors?: { after?: string } } }>(url, params, tp.token);
    paginas++;
    return r;
  };
  const inicio = { platform: "instagram", fields: campos, limit: "25" };

  // 1) Lo nuevo desde la última lectura.
  let incrementalCompleto = false;
  if (est.tope) {
    let url: string | null = `${tp.pagina}/conversations`; let params: Record<string, string> = inicio; let topeNuevo = est.tope;
    let parar = false;
    while (url && !parar && queda() > 20000) {
      const r = await leerPagina(url, params); params = {};
      for (const c of r.data || []) {
        if (c.updated_time <= est.tope) { parar = true; break; }
        if (c.updated_time > topeNuevo) topeNuevo = c.updated_time;
        await procesar(c);
      }
      url = r.paging?.next || null;
    }
    if (parar || !url) { est.tope = topeNuevo; incrementalCompleto = true; }
  }

  // 2) Relleno hacia atrás hasta `objetivo`.
  if (est.next !== null) {
    const continuar = typeof est.next === "string";
    let url: string | null = continuar ? (est.next as string) : `${tp.pagina}/conversations`;
    let params: Record<string, string> = continuar ? {} : inicio;
    if (!continuar) est.hasta = undefined;
    // Mientras el listado pasa por conversaciones ya guardadas, se lista en ligero (solo id y fecha) y solo se leen las que cambiaron.
    const ups = Object.values(cache).map((c) => c.upd).sort();
    const masViejoGuardado = ups.length > 50 ? ups[0] : "";
    let ligero = Boolean(masViejoGuardado) && (!est.hasta || est.hasta > masViejoGuardado);
    while (url && queda() > 20000) {
      let r;
      const p = { ...params, platform: "instagram", ...(ligero ? { fields: "id,updated_time", limit: "100" } : { fields: campos, limit: "25" }) };
      try { r = await leerPagina(url, p); } catch (e) { est.error = String(e).slice(0, 200); est.next = undefined; est.hasta = undefined; break; }
      params = {};
      for (const c0 of r.data || []) {
        if (queda() < 15000) break;
        if (!est.tope || c0.updated_time > est.tope) est.tope = c0.updated_time;
        const prev = cache[c0.id];
        if (!prev || prev.upd < c0.updated_time || !prev.completo) {
          const c = ligero ? await grafoPagina<RawConv>(c0.id, { fields: `id,updated_time,participants,messages.limit(50){${CAMPOS_MIN}}` }, tp.token) : c0;
          await procesar(c);
        }
        est.hasta = c0.updated_time;
      }
      if (queda() < 15000) { est.next = url; break; } // se repite esta página la próxima vez
      if (ligero && est.hasta && est.hasta < masViejoGuardado) ligero = false;
      url = r.paging?.next || null;
      est.next = url;
      if (est.hasta && est.hasta.slice(0, 10) < est.objetivo) { est.next = null; break; }
    }
    if (!url) est.next = null;
  }

  // Se guardan solo 150 días de conversaciones.
  const limite = diaAtras(150);
  Object.keys(cache).forEach((k) => { if (cache[k].upd.slice(0, 10) < limite) delete cache[k]; });
  est.leido = new Date().toISOString();
  await guardar("dms", cache); await guardar("dms_estado", est); await marcarSync("dms");
  return { nuevas, actualizadas, paginas, mensajesExtra, total: Object.keys(cache).length, incremental: incrementalCompleto, relleno_hasta: est.hasta || "—", relleno_pendiente: est.next !== null, objetivo: est.objetivo, segundos: Math.round((Date.now() - t0) / 1000), ...(est.error ? { error: est.error } : {}) };
}

// Comentarios recientes en las publicaciones (para saber quién llega por un lead magnet de comentario).
export async function syncComentarios(dias = 60, presupuestoMs = 60000): Promise<Record<string, unknown>> {
  const t0 = Date.now();
  const tp = await tokenPagina();
  if (!tp?.ig) throw new Error("Sin cuenta de Instagram");
  const { leer, guardar } = await import("./store");
  const guardados = await leer<Record<string, ComentarioIG>>("comentarios_ig", {});
  const desde = diaAtras(dias);
  const media: { id: string; permalink?: string; timestamp: string; comments_count?: number }[] = [];
  let url: string | null = `${tp.ig}/media`; let params: Record<string, string> = { fields: "id,permalink,timestamp,comments_count", limit: "50" };
  for (let i = 0; i < 6 && url; i++) {
    const r: { data: typeof media; paging?: { next?: string } } = await grafoPagina(url, params, tp.token); params = {};
    media.push(...(r.data || []));
    if ((r.data || []).some((m) => m.timestamp.slice(0, 10) < desde)) break;
    url = r.paging?.next || null;
  }
  let leidos = 0, nuevos = 0, errores = 0;
  const conComentarios = media.filter((m) => m.timestamp.slice(0, 10) >= desde && (m.comments_count || 0) > 0);
  for (const m of conComentarios) {
    if (Date.now() - t0 > presupuestoMs) break;
    const code = String(m.permalink || "").match(/instagram\.com\/(?:reel|p|tv)\/([A-Za-z0-9_-]+)/)?.[1] || m.id;
    let curl: string | null = `${m.id}/comments`; let cp: Record<string, string> = { fields: "id,text,timestamp,username", limit: "50" };
    for (let i = 0; i < 4 && curl; i++) {
      try {
        const r: { data: { id: string; text?: string; timestamp: string; username?: string }[]; paging?: { next?: string } } = await grafoPagina(curl, cp, tp.token); cp = {};
        let viejos = 0;
        for (const c of r.data || []) {
          leidos++;
          if (!guardados[c.id]) nuevos++;
          if (guardados[c.id]) viejos++;
          guardados[c.id] = { u: String(c.username || "").toLowerCase(), t: new Date(c.timestamp).toISOString(), x: String(c.text || "").slice(0, 200), p: `https://www.instagram.com/reel/${code}/` };
        }
        if (viejos === (r.data || []).length && viejos > 0) break; // ya teníamos esta página
        curl = r.paging?.next || null;
      } catch { errores++; break; }
    }
  }
  const limite = diaAtras(150);
  Object.keys(guardados).forEach((k) => { if (guardados[k].t.slice(0, 10) < limite) delete guardados[k]; });
  await guardar("comentarios_ig", guardados);
  return { publicaciones: conComentarios.length, leidos, nuevos, total: Object.keys(guardados).length, errores, segundos: Math.round((Date.now() - t0) / 1000) };
}
