import { NextResponse } from "next/server";
import { cronCorrecto } from "../../../_panel/auth";
import { ninjo, ninjoHerramienta } from "../../../_panel/ninjo";
import { estudioAperturas, revisarOfertas } from "../../../_panel/sincronizar";
import { seguidoresDetalle, accionesRecientes, historiasMeta, pruebaDMs } from "../../../_panel/meta";
import { guardar, leer } from "../../../_panel/store";
import { ventasWhop, whopListo } from "../../../_panel/ventas";
import { muestraDMs, sondeoDMs, syncComentarios, syncDMs } from "../../../_panel/dms";
import { atribucionVentas, diaMadrid, estudioAperturasMeta, syncOrigenAgendas, syncPlantillas, tipoApertura, syncEmbudo as embudoDe } from "../../../_panel/sincronizar";
import { guardarClientas, leerClientas } from "../../../_panel/clientas";
import { agendarGHL, bloquearGHL, calendariosGHL, ghlListo, huecosGHL, permisosGHL, syncGHL } from "../../../_panel/ghl";

// Diagnóstico (solo con CRON_SECRET): prueba parámetros de la búsqueda de conversaciones de Ninjo
// y devuelve solo los recuentos, nunca las conversaciones.
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!cronCorrecto(req)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const ruta = q._ruta || "/api/v1/analytics/conversations/search";
  delete q._ruta;
  if (q._aperturas) {
    try { return NextResponse.json(await estudioAperturas(Number(q._aperturas) > 1 ? Number(q._aperturas) : 30)); }
    catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 }); }
  }
  if (q._buscardm) {
    // Mensajes de ellas (no nuestros) que encajan con una expresión: cuántos por semana y algunos ejemplos recortados, sin nombres.
    const re = new RegExp(String(q._buscardm), "i");
    const desde = String(q.desde || "2026-10-01");
    const cache = await leer<Record<string, { msgs: { t: string; o: number; x?: string }[] }>>("dms", {});
    const lunes = (t: string) => { const d = new Date(t); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
    const sem: Record<string, { mensajes: number; personas: Set<string>; activas: Set<string> }> = {};
    const ejemplos: { t: string; x: string }[] = [];
    for (const [cid, c] of Object.entries(cache)) {
      for (const m of c.msgs) {
        if (m.o || !m.x || m.t.slice(0, 10) < desde) continue;
        const w = lunes(m.t); const x = (sem[w] ||= { mensajes: 0, personas: new Set(), activas: new Set() });
        x.activas.add(cid);
        if (re.test(m.x)) { x.mensajes++; x.personas.add(cid); if (ejemplos.length < 400) ejemplos.push({ t: m.t.slice(0, 10), x: m.x.replace(/\S+@\S+/g, "[correo]").replace(/@[\w.]+/g, "@…").replace(/\+?\d[\d\s.-]{7,}\d/g, "[teléfono]").slice(0, 140) }); }
      }
    }
    return NextResponse.json({ semanas: Object.entries(sem).sort().map(([w, v]) => ({ semana: w, personas: v.personas.size, activas: v.activas.size, mensajes: v.mensajes })), ejemplos });
  }
  if (q._salientes) {
    // Lo que enviamos cada día (solo lectura): todos los mensajes nuestros, los que abren conversación
    // (primer mensaje de la conversación) y las plantillas más usadas, con nombres y datos tapados.
    const desde = String(q._salientes);
    const cache = await leer<Record<string, { msgs: { t: string; o: number; x?: string; k?: string }[] }>>("dms", {});
    const est = await leer<Record<string, unknown>>("dms_estado", {});
    const dia = (t: string) => diaMadrid(t);
    const tapar = (x: string) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/\S+@\S+/g, "[correo]").replace(/@[\w.]+/g, "@…").replace(/\+?\d[\d\s.-]{7,}\d/g, "[tel]")
      .replace(/^(\W*(hola+|hey|buenas|e+y+|holi)\W+(que tal\s+)?)([a-zñ]+)/, "$1[nombre]")
      .replace(/\s+/g, " ").trim().slice(0, 90);
    type D = { nuestros: number; abren: number; abren_tipo: Record<string, number>; reabren: number; reabren_tipo: Record<string, number>; ellas: number };
    const dias: Record<string, D> = {};
    const plantillas: Record<string, { n: number; tipo: string; dias: Record<string, number>; responden: number }> = {};
    for (const c of Object.values(cache)) {
      const ms = c.msgs.slice().sort((a, b) => a.t.localeCompare(b.t));
      ms.forEach((m, i) => {
        const d = dia(m.t); if (d < desde) return;
        const x = (dias[d] ||= { nuestros: 0, abren: 0, abren_tipo: {}, reabren: 0, reabren_tipo: {}, ellas: 0 });
        if (!m.o) { x.ellas++; return; }
        x.nuestros++;
        const prev = ms[i - 1];
        const abre = i === 0;
        // "reabre": mensaje nuestro tras más de 3 días sin actividad en la conversación.
        const reabre = !abre && prev && new Date(m.t).getTime() - new Date(prev.t).getTime() > 3 * 864e5;
        if (!abre && !reabre) return;
        const tipo = tipoApertura(m.x || "") || (m.k ? "[" + m.k + "]" : "sin_clasificar");
        if (abre) { x.abren++; x.abren_tipo[tipo] = (x.abren_tipo[tipo] || 0) + 1; }
        else { x.reabren++; x.reabren_tipo[tipo] = (x.reabren_tipo[tipo] || 0) + 1; }
        const k = (abre ? "ABRE · " : "REABRE · ") + tapar(m.x || "[" + (m.k || "sin texto") + "]");
        const p = (plantillas[k] ||= { n: 0, tipo, dias: {}, responden: 0 });
        p.n++; p.dias[d] = (p.dias[d] || 0) + 1;
        if (ms.slice(i + 1).some((y) => !y.o)) p.responden++;
      });
    }
    return NextResponse.json({ dms_estado: { leido: est.leido, tope: est.tope, error: est.error, objetivo: est.objetivo }, conversaciones: Object.keys(cache).length,
      dias: Object.entries(dias).sort().map(([d, v]) => ({ dia: d, ...v })),
      plantillas: Object.entries(plantillas).filter(([, v]) => v.n >= Number(q.min || 3) && (!q.tipo || v.tipo === q.tipo) && (!q.dia || v.dias[String(q.dia)])).sort((a, b) => b[1].n - a[1].n).slice(0, 40).map(([k, v]) => ({ texto: k, ...v })) });
  }
  if (q._plantillas) {
    // Recalcula la comparación de plantillas y devuelve los totales por plantilla (textos con {nombre}, sin datos personales).
    try {
      const r = await syncPlantillas();
      const g = await leer<{ plantillas: { id: string; tipo: string; texto: string; desde: string; hasta: string }[]; filas: { p: string; d: string; e: number; r: number; o: number; x: number; a: number; v: number }[] }>("plantillas", { plantillas: [], filas: [] });
      const desde = String(q.desde || "2000-01-01");
      return NextResponse.json({ ...r, plantillas: g.plantillas.map((p) => { const t = { e: 0, r: 0, o: 0, x: 0, a: 0, v: 0 }; g.filas.filter((f) => f.p === p.id && f.d >= desde).forEach((f) => { (Object.keys(t) as (keyof typeof t)[]).forEach((k) => { t[k] += f[k]; }); }); return { ...p, ...t }; }) });
    } catch (e) { return NextResponse.json({ error: String(e).slice(0, 300) }); }
  }
  if (q._bienv) {
    // Todas las bienvenidas enviadas desde una fecha, estén donde estén en la conversación (no solo como primer mensaje).
    const cache = await leer<Record<string, { msgs: { t: string; o: number; x?: string; k?: string }[] }>>("dms", {});
    const desde = String(q._bienv);
    let primero = 0, enMedio = 0, conversaciones = 0; const porDia: Record<string, number> = {};
    for (const c of Object.values(cache)) {
      let hay = false;
      c.msgs.forEach((m, i) => { if (!m.o || diaMadrid(m.t) < desde || tipoApertura(m.x || "") !== "b") return; hay = true; if (i === 0) primero++; else enMedio++; porDia[diaMadrid(m.t)] = (porDia[diaMadrid(m.t)] || 0) + 1; });
      if (hay) conversaciones++;
    }
    return NextResponse.json({ primero, enMedio, conversaciones, porDia });
  }
  if (q._origenagendas) {
    try { return NextResponse.json(await syncOrigenAgendas()); } catch (e) { return NextResponse.json({ error: String(e).slice(0, 300) }); }
  }
  if (q._informe) {
    // Corrige una casilla del informe del consultor: _informe=AAAA-MM&k=fila&valor=número (valor vacío la devuelve al automático).
    const mes = String(q._informe), k = String(q.k || "");
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes) || !/^[a-zA-Z]{2,20}$/.test(k)) return NextResponse.json({ error: "mes o fila no válidos" });
    const todo = await leer<Record<string, { v?: Record<string, number>; foto?: Record<string, number>; actualizado?: string }>>("informe_consultor", {});
    const m = { ...(todo[mes] || {}) }; m.v = { ...(m.v || {}) };
    const n = q.valor === undefined || q.valor === "" ? null : Number(q.valor);
    if (n === null) delete m.v[k]; else if (Number.isFinite(n)) m.v[k] = Math.round(n * 100) / 100; else return NextResponse.json({ error: "número no válido" });
    m.actualizado = new Date().toISOString(); todo[mes] = m;
    await guardar("informe_consultor", todo);
    return NextResponse.json({ ok: true, mes: m });
  }
  if (q._cobros) {
    // Cobros pagados desde una fecha, sin datos personales (la clienta va como número), para revisar el informe del consultor.
    const ventas = await leer<{ id: string; fuente: string; fecha: string; estado: string; importe: number; neto?: number; producto: string; email: string }[]>("ventas", []);
    const manuales = await leer<{ id: string; fuente: string; fecha: string; estado: string; importe: number; neto?: number; producto: string; email: string }[]>("ventas_manuales", []);
    const excl = await leer<Record<string, unknown>>("ventas_excluidas", {});
    const ok = new Set(["APPROVED", "COMPLETE", "PAID"]);
    const todas = [...ventas, ...manuales].filter((v) => ok.has(String(v.estado).toUpperCase()) && !excl[v.id]).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const idx = new Map<string, number>(); const cli = (v: { email: string; id: string }) => { const k = String(v.email || v.id).toLowerCase(); if (!idx.has(k)) idx.set(k, idx.size + 1); return idx.get(k)!; };
    const previas = new Map<number, number>();
    const filas = todas.map((v) => { const c = cli(v); const n = previas.get(c) || 0; previas.set(c, n + 1); return { fecha: v.fecha.slice(0, 10), fuente: v.fuente, importe: v.importe, neto: v.neto ?? null, producto: String(v.producto || "").slice(0, 60), clienta: c, compras_antes: n }; });
    return NextResponse.json(filas.filter((f) => f.fecha >= String(q._cobros)));
  }
  if (q._whop) {
    // Prueba de Whop (solo lectura, sin datos personales): cuántos cobros, por mes y moneda, y si llega el correo.
    if (!whopListo()) return NextResponse.json({ error: "Falta WHOP_API_KEY" });
    try {
      const { ventas } = await ventasWhop(Date.UTC(2015, 0, 1));
      const meses: Record<string, { n: number; pagado: number; neto: number }> = {};
      ventas.forEach((v) => { const m = v.fecha.slice(0, 7); const x = (meses[m] ||= { n: 0, pagado: 0, neto: 0 }); x.n++; x.pagado = Math.round(x.pagado + v.importe); x.neto = Math.round(x.neto + (v.neto ?? v.importe)); });
      const productos: Record<string, number> = {}; ventas.forEach((v) => { productos[v.producto || "—"] = (productos[v.producto || "—"] || 0) + 1; });
      return NextResponse.json({ cobros: ventas.length, con_correo: ventas.filter((v) => v.email).length, con_comision: ventas.filter((v) => typeof v.neto === "number").length,
        monedas: Array.from(new Set(ventas.map((v) => v.moneda))), meses, productos, ultimo: ventas.map((v) => v.fecha).sort().pop() || null });
    } catch (e) { return NextResponse.json({ error: String(e).slice(0, 300) }); }
  }
  if (q._sincro) {
    // Última actualización de cada fuente y las últimas ejecuciones (solo lectura).
    const meta = await leer<Record<string, string>>("meta", {});
    const registro = await leer<Record<string, unknown>[]>("registro", []);
    return NextResponse.json({ meta, registro: registro.slice(0, 6) });
  }
  if (q._conv) {
    // Primeros mensajes de una conversación (tipo y texto recortado), para revisar su origen.
    const cache = await leer<Record<string, { msgs: { t: string; o: number; x?: string; k?: string }[] }>>("dms", {});
    const c = cache[String(q._conv)];
    return NextResponse.json(c ? c.msgs.slice(0, 8).map((m) => ({ t: m.t, de: m.o ? "nosotros" : "ella", k: m.k, x: String(m.x || "").slice(0, 90) })) : { error: "no está" });
  }
  if (q._aperturasmeta) {
    try { return NextResponse.json(await estudioAperturasMeta(String(q._aperturasmeta))); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._atribucion) {
    const desde = String(q._atribucion);
    const ads = await leer<{ filas?: { fecha: string; campana: string; conjunto: string; anuncio: string; gasto: number; impresiones: number; seguidores: number; conversaciones: number; visitas_perfil: number; objetivo?: string }[] }>("anuncios", {});
    return NextResponse.json({ ...(await atribucionVentas(desde)), anuncios: (ads.filas || []).filter((f) => f.fecha >= desde && f.gasto > 0) });
  }
  if (q._serie) {
    // Series diarias completas para análisis (correos sustituidos por una huella, sin nombres).
    const { createHash } = await import("crypto");
    const h = (t?: string) => (t ? createHash("sha256").update(String(t).toLowerCase().trim()).digest("hex").slice(0, 12) : "");
    const [ig, seg, ads, emb, ag, res, ve, vm, vx] = await Promise.all([
      leer<Record<string, unknown>>("instagram", {}), leer<Record<string, unknown>>("seguidores", {}), leer<{ filas?: Record<string, unknown>[] }>("anuncios", {}),
      leer<Record<string, Record<string, unknown>>>("embudo", {}), leer<Record<string, string>[]>("agendas", []), leer<Record<string, Record<string, unknown>>>("resultados", {}),
      leer<Record<string, unknown>[]>("ventas", []), leer<Record<string, unknown>[]>("ventas_manuales", []), leer<Record<string, unknown>>("ventas_excluidas", {}),
    ]);
    const adsDia: Record<string, { gasto: number; seg: number; conv: number }> = {};
    (ads.filas || []).forEach((f) => { const d = (adsDia[String(f.fecha)] ||= { gasto: 0, seg: 0, conv: 0 }); d.gasto += Number(f.gasto) || 0; d.seg += Number(f.seguidores) || 0; d.conv += Number(f.conversaciones) || 0; });
    const ORIG = ["bienvenida", "saludo", "historia", "leadmagnet", "comentario", "palabra", "mensaje"];
    return NextResponse.json({
      ig: { seguidores_dia: ig.seguidores_dia, altas_dia: ig.altas_dia, bajas_dia: ig.bajas_dia },
      total: Object.fromEntries(Object.entries(seg).map(([k, v]) => [k, (v as { seguidores?: number })?.seguidores ?? v])),
      ads: adsDia,
      embudo: Object.fromEntries(Object.entries(emb).map(([k, v]) => [k, { fuente: v.fuente || "ninjo", entran: ORIG.reduce((t, o) => t + (Number(v[`${o}_entran`]) || 0), 0), ...Object.fromEntries(ORIG.map((o) => [o, Number(v[`${o}_entran`]) || 0])), ap_b: v.ap_b, ap_b_resp: v.ap_b_resp, ap_s: v.ap_s, k_conv: v.k_conv, k_ofertas: v.k_ofertas, k_datos: v.k_datos }])),
      recorridos: Object.fromEntries(Object.entries(await leer<Record<string, Record<string, unknown>>>("recorridos", {})).map(([k, v]) => [k, { origen: v.origen, entrada: v.entrada, respondio: v.respondio, final: v.final, datos: v.datos }])),
      agendas: ag.map((a) => ({ id: a.id, contacto: a.contacto, reservada: a.reservada, fecha: a.fecha, estado: a.estado, e: h(a.email), setter: a.setter, origen: a.origen })),
      resultados: res,
      ventas: ve.map((v) => ({ id: v.id, fuente: v.fuente, fecha: v.fecha, estado: v.estado, importe: v.importe, neto: v.neto, producto: v.producto, e: h(String(v.email || "")) })),
      manuales: vm.map((v) => ({ ...v, email: undefined, nombre: undefined, e: h(String(v.email || "")) })),
      excluidas: Object.keys(vx),
    });
  }
  if (q._resumen) {
    // Resumen diario desde una fecha: Instagram, anuncios, embudo de DMs, agendas y ventas (solo números).
    const desde = String(q._resumen);
    const [emb, ig, ads, ag, ve] = await Promise.all([
      leer<Record<string, Record<string, unknown>>>("embudo", {}), leer<{ altas_dia?: Record<string, number>; bajas_dia?: Record<string, number>; seguidores_dia?: Record<string, number> }>("instagram", {}),
      leer<{ filas?: { fecha: string; seguidores: number; gasto: number; conversaciones?: number }[] }>("anuncios", {}), leer<{ reservada: string; fecha: string; estado: string }[]>("agendas", []),
      leer<{ fecha: string; estado: string; importe: number; moneda: string }[]>("ventas", []),
    ]);
    const dias: Record<string, Record<string, number | string>> = {};
    const d = (k: string) => (dias[k] ||= { dia: k });
    const ORIG = ["bienvenida", "saludo", "historia", "leadmagnet", "comentario", "palabra", "mensaje"];
    Object.entries(emb).filter(([k]) => k >= desde).forEach(([k, v]) => { const x = d(k); x.fuente = String(v.fuente || "ninjo"); x.entran = ORIG.reduce((t, o) => t + (Number(v[`${o}_entran`]) || 0), 0); x.inbound = Number(v.mensaje_entran || 0) + Number(v.palabra_entran || 0) + Number(v.leadmagnet_entran || 0); x.aperturas = ["b", "s", "h", "o"].reduce((t, a) => t + (Number(v[`ap_${a}`]) || 0), 0); x.ap_resp = ["b", "s", "h", "o"].reduce((t, a) => t + (Number(v[`ap_${a}_resp`]) || 0), 0); x.conv = Number(v.k_conv || 0); x.ofertas = Number(v.k_ofertas || 0); x.datos = Number(v.k_datos || 0); });
    Object.entries(ig.altas_dia || {}).filter(([k]) => k >= desde).forEach(([k, v]) => { d(k).altas = v; d(k).bajas = (ig.bajas_dia || {})[k] ?? ""; });
    Object.entries(ig.seguidores_dia || {}).filter(([k]) => k >= desde).forEach(([k, v]) => { d(k).seguidores = v; });
    (ads.filas || []).filter((f) => f.fecha >= desde).forEach((f) => { const x = d(f.fecha); x.gasto = Math.round(((Number(x.gasto) || 0) + f.gasto) * 100) / 100; x.seg_ads = (Number(x.seg_ads) || 0) + (f.seguidores || 0); });
    ag.filter((a) => a.estado !== "CANCELLED" && String(a.reservada).slice(0, 10) >= desde).forEach((a) => { const x = d(String(a.reservada).slice(0, 10)); x.agendadas = (Number(x.agendadas) || 0) + 1; });
    ve.filter((v) => ["APPROVED", "COMPLETE", "PAID"].includes(v.estado) && String(v.fecha).slice(0, 10) >= desde).forEach((v) => { const x = d(String(v.fecha).slice(0, 10)); x.ventas = (Number(x.ventas) || 0) + 1; x.importe = Math.round(((Number(x.importe) || 0) + v.importe) * 100) / 100; });
    return NextResponse.json(Object.values(dias).sort((a, b) => String(a.dia).localeCompare(String(b.dia))));
  }
  if (q._clientas) {
    // Lista de clientas activas. Con confirmar=1 y nombres (una por línea), la reemplaza.
    if (q.confirmar === "1" && q.nombres) return NextResponse.json({ total: (await guardarClientas(q.nombres, "Admin")).activas.length });
    return NextResponse.json({ total: (await leerClientas()).activas.length });
  }
  if (q._agendar && q.confirmar === "1") {
    // Agenda una llamada en GoHighLevel (lo mismo que el botón del panel). Solo con confirmar=1.
    try {
      const cal = q.calendario || (await calendariosGHL())[0]?.id || "";
      return NextResponse.json(await agendarGHL({ calendario: cal, inicio: q._agendar, nombre: q.nombre || "", email: q.email, telefono: q.telefono, instagram: q.instagram, fueraDeHueco: q.forzar === "1" }));
    } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._bloquear && q.confirmar === "1") {
    // Bloquea una hora en GoHighLevel (lo mismo que el botón del panel). Solo con confirmar=1.
    try {
      const cal = q.calendario || (await calendariosGHL())[0]?.id || "";
      return NextResponse.json(await bloquearGHL({ calendario: cal, inicio: q._bloquear, fin: q.fin, titulo: q.titulo || "" }));
    } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._ghlpermisos) {
    try { return NextResponse.json(await permisosGHL()); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._huecos) {
    // Huecos libres de un día en cada calendario de GoHighLevel (solo lectura).
    try { const cals = await calendariosGHL(); return NextResponse.json(await Promise.all(cals.map(async (c) => ({ ...c, huecos: await huecosGHL(c.id, q._huecos).catch((e) => String(e)) })))); }
    catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._ghl) {
    if (!ghlListo()) return NextResponse.json({ error: "Falta GHL_TOKEN" });
    try { return NextResponse.json(await syncGHL()); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._syncdms) {
    try { return NextResponse.json(await syncDMs(Number(q.seg || 240) * 1000, q.objetivo || undefined)); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._comentarios) {
    try { return NextResponse.json(await syncComentarios(Number(q._comentarios) || 60, Number(q.seg || 240) * 1000)); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._embudometa) {
    try { return NextResponse.json(await embudoDe(Number(q._embudometa) || 21, { fuente: "meta", simular: q.guardar !== "1" })); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._dmssondeo) {
    try { return NextResponse.json(await sondeoDMs(Number(q._dmssondeo) || 40)); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._embudodias) {
    const emb = await leer<Record<string, Record<string, unknown>>>("embudo", {});
    const sum = (v: Record<string, unknown>, suf: string) => Object.entries(v).filter(([k, x]) => k.endsWith(suf) && typeof x === "number").reduce((t, [, x]) => t + Number(x), 0);
    return NextResponse.json(Object.entries(emb).sort().slice(-Number(q._embudodias)).map(([k, v]) => ({ dia: k, calc: v.calculado_en, entran: sum(v, "_entran"), conversan: sum(v, "_conversan"), ap_b: v.ap_b, ap_s: v.ap_s, ap_b_resp: v.ap_b_resp, ap_s_resp: v.ap_s_resp, ap_nuevo: v.ap_nuevo, k_datos: v.k_datos, k_conv: v.k_conv, k_ofertas: v.k_ofertas, rev: v.conversaciones_revisadas })));
  }
  if (q._dmsmuestra) {
    try { return NextResponse.json(await muestraDMs(Number(q._dmsmuestra) || 3)); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._dms) {
    try { return NextResponse.json(await pruebaDMs()); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._historias) {
    let ig: unknown; try { ig = await historiasMeta(); } catch (e) { ig = { error: String(e) }; }
    // Cómo llegan a Ninjo las respuestas a historias: tipos y campos de los mensajes entrantes (sin texto).
    const desde = new Date(Date.now() - 3 * 864e5).toISOString();
    type M = Record<string, unknown> & { direction?: string; type?: string };
    const p = await ninjoHerramienta<{ conversations: { messages?: M[] }[] }>("search_conversations", { has_agent: "any", channel: "INSTAGRAM", sort_by: "last_message_at", limit: 100, last_message_after: desde, page: 1 });
    const tipos: Record<string, number> = {}; const ejemplos: string[] = [];
    for (const c of p.conversations || []) for (const m of c.messages || []) {
      const k = `${m.direction}|${m.type}`; tipos[k] = (tipos[k] || 0) + 1;
      if (/story|histor/i.test(JSON.stringify(m)) && ejemplos.length < 8) ejemplos.push(JSON.stringify(Object.fromEntries(Object.entries(m).map(([kk, vv]) => [kk, kk === "content" ? String(vv).slice(0, 60) : vv]))).slice(0, 400));
    }
    return NextResponse.json({ ig, tipos, ejemplos });
  }
  if (q._ofertas) {
    try { return NextResponse.json(await revisarOfertas(Number(q._ofertas) || 30)); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._accs) {
    try { return NextResponse.json(await accionesRecientes(Number(q._accs) || 7)); } catch (e) { return NextResponse.json({ error: String(e) }); }
  }
  if (q._seg) {
    // Seguidores reales por día: foto diaria del total, altas/bajas de Instagram, seguidores de anuncios y bienvenidas de Ninjo.
    const dias = Math.min(28, Number(q._seg) || 5);
    const desde = new Date(Date.now() - (dias + 1) * 864e5).toISOString().slice(0, 10);
    const fotos = await leer<Record<string, { seguidores: number }>>("seguidores", {});
    const ads = await leer<{ filas?: { fecha: string; seguidores: number; gasto: number }[] }>("anuncios", {});
    const porDiaAds: Record<string, { seg: number; gasto: number }> = {};
    for (const f of ads.filas || []) if (f.fecha >= desde) { const d = (porDiaAds[f.fecha] ||= { seg: 0, gasto: 0 }); d.seg += f.seguidores; d.gasto += f.gasto; }
    let ninjo: unknown = null; try { ninjo = await estudioAperturas(dias + 1); } catch (e) { ninjo = String(e); }
    let ig: unknown = null; try { ig = await seguidoresDetalle(dias); } catch (e) { ig = String(e); }
    const emb = await leer<Record<string, Record<string, unknown>>>("embudo", {});
    const embudo = Object.fromEntries(Object.entries(emb).filter(([k]) => k >= desde).sort().map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([kk, vv]) => typeof vv === "number"))]));
    return NextResponse.json({ fotos: Object.fromEntries(Object.entries(fotos).filter(([k]) => k >= desde).sort()), ads: porDiaAds, ig, embudo, ninjo: q.ninjo ? JSON.stringify(ninjo).slice(0, 4000) : undefined });
  }
  if (q._origenes) {
    // Cómo empiezan las conversaciones: tipos de mensaje, campos disponibles y primeros textos (recortados).
    const dias = Number(q._origenes) > 1 ? Number(q._origenes) : 7;
    const desde = new Date(Date.now() - dias * 864e5).toISOString();
    type M = Record<string, unknown> & { direction?: string; type?: string; content?: string; sent_at?: string; author?: string };
    type P = { conversations: { messages?: M[]; meta?: Record<string, unknown> }[]; total_pages: number };
    const p1 = await ninjoHerramienta<P>("search_conversations", { has_agent: "any", channel: "INSTAGRAM", sort_by: "first_message_at", limit: 100, first_message_after: desde, page: 1 });
    const mas = await Promise.all(Array.from({ length: Math.min(9, (p1.total_pages || 1) - 1) }, (_, i) => ninjoHerramienta<P>("search_conversations", { has_agent: "any", channel: "INSTAGRAM", sort_by: "first_message_at", limit: 100, first_message_after: desde, page: i + 2 })));
    const p = { conversations: [p1, ...mas].flatMap((x) => x.conversations || []) };
    const tipos: Record<string, number> = {}, campos: Record<string, number> = {}, metaCampos: Record<string, number> = {};
    const ejemplos: Record<string, string[]> = {};
    for (const c of p.conversations || []) {
      Object.keys(c.meta || {}).forEach((k) => { metaCampos[k] = (metaCampos[k] || 0) + 1; });
      const ms = (c.messages || []).slice().sort((a, b) => String(a.sent_at).localeCompare(String(b.sent_at)));
      const m0 = ms[0]; if (!m0) continue;
      Object.keys(m0).forEach((k) => { campos[k] = (campos[k] || 0) + 1; });
      const ap = m0.direction === "OUTBOUND" ? (/bienvenida/i.test(String(m0.content)) ? "bienv" : /llevo viendo|llevo un tiempo|viendote|viéndote/i.test(String(m0.content)) ? "seguid" : /historia/i.test(String(m0.content)) ? "historia" : "otro") : "";
      const k = `${m0.direction}|${m0.type}|${m0.author}|${ap}`;
      tipos[k] = (tipos[k] || 0) + 1;
      const l = (ejemplos[k] ||= []);
      if (l.length < 14 && (m0.direction === "INBOUND" || ap === "otro" || ap === "historia")) l.push(JSON.stringify(Object.fromEntries(Object.entries(m0).filter(([kk]) => !["content"].includes(kk)))).slice(0, 300) + " || " + String(m0.content || "").slice(0, 90));
    }
    return NextResponse.json({ total: (p.conversations || []).length, tipos, campos, metaCampos, ejemplos, metaEjemplo: JSON.stringify(p.conversations?.[0]?.meta || {}).slice(0, 1500) });
  }
  if (q._ventas) {
    // Resumen de cobros del mes para revisar facturación frente a cash (sin correos: solo iniciales).
    const { leer } = await import("../../../_panel/store");
    const ventas = await leer<{ id: string; fuente: string; fecha: string; estado: string; importe: number; producto: string; email: string; nombre: string }[]>("ventas", []);
    const manuales = await leer<typeof ventas>("ventas_manuales", []);
    const ok = new Set(["APPROVED", "COMPLETE", "PAID"]);
    const todas = [...ventas, ...manuales].filter((v) => ok.has(String(v.estado).toUpperCase())).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
    const desde = String(q._ventas).length === 10 ? String(q._ventas) : new Date().toISOString().slice(0, 8) + "01";
    const porCli = new Map<string, typeof todas>();
    todas.forEach((v) => { const k = (v.email || v.id).toLowerCase(); porCli.set(k, [...(porCli.get(k) || []), v]); });
    const ini = (n: string) => n.split(/\s+/).map((x) => x.slice(0, 2)).join(" ");
    const filas = Array.from(porCli.entries()).filter(([, l]) => l.some((v) => v.fecha.slice(0, 10) >= desde)).map(([k, l]) => ({
      cli: ini(l[0].nombre || k.slice(0, 3)), sinEmail: !l[0].email, primero: l[0].fecha.slice(0, 10), nueva: l[0].fecha.slice(0, 10) >= desde,
      cobros: l.map((v) => `${v.fecha.slice(0, 10)} ${v.fuente} ${v.importe} neto ${(v as { neto?: number }).neto ?? "-"} [${(v.producto || "").slice(0, 40)}]`),
    }));
    const mes = todas.filter((v) => v.fecha.slice(0, 10) >= desde);
    return NextResponse.json({ desde, cash: mes.reduce((t, v) => t + v.importe, 0), cobros: mes.length, clientas: filas.length, nuevas: filas.filter((f) => f.nueva).length, filas });
  }
  if (q._rec) {
    // Resumen de recorridos desde una fecha: cuántas personas llegan a cada paso (aproximado, sin cruce por correo).
    const { leer } = await import("../../../_panel/store");
    const [rec, ags, res] = await Promise.all([
      leer<Record<string, { origen: string; entrada: string; respondio?: string; final?: boolean; datos?: boolean }>>("recorridos", {}),
      leer<{ id: string; contacto: string; estado: string }[]>("agendas", []),
      leer<Record<string, { asistio?: string; vendido?: string }>>("resultados", {}),
    ]);
    const desde = String(q._rec).length === 10 ? String(q._rec) : "2026-11-01";
    const porC = new Map<string, { a: boolean; v: boolean; c: boolean }>();
    ags.filter((a) => a.estado !== "CANCELLED").forEach((a) => { const x = porC.get(a.contacto) || { a: false, v: false, c: false }; const z = res[a.id] || {}; x.a = true; if (z.asistio === "si" || a.estado === "SHOWED") x.v = true; if (z.vendido === "si") x.c = true; porC.set(a.contacto, x); });
    const out: Record<string, Record<string, number>> = {};
    Object.entries(rec).filter(([, r]) => r.entrada.slice(0, 10) >= desde).forEach(([id, r]) => {
      const o = (out[r.origen] ||= { entro: 0, respondio: 0, final: 0, datos: 0, agendo: 0, vino: 0, compro: 0 }); const t = (out.TOTAL ||= { entro: 0, respondio: 0, final: 0, datos: 0, agendo: 0, vino: 0, compro: 0 });
      const y = porC.get(id);
      [o, t].forEach((z) => { z.entro++; if (r.respondio) z.respondio++; if (r.final) z.final++; if (r.datos) z.datos++; if (y?.a) z.agendo++; if (y?.v) z.vino++; if (y?.c) z.compro++; });
    });
    const temas: Record<string, { entro: number; video: number; agendo: number; compro: number }> = {};
    const compradoras: unknown[] = [];
    Object.entries(rec).filter(([, r]) => r.entrada.slice(0, 10) >= desde).forEach(([id, r]) => {
      const rr = r as typeof r & { tema?: string; temaFuente?: string; dice?: string; dolor?: string; objetivo?: string; resumen?: string };
      const t = rr.tema || "Sin identificar"; const x = (temas[t] ||= { entro: 0, video: 0, agendo: 0, compro: 0 }); const y = porC.get(id);
      x.entro++; if (rr.temaFuente && rr.temaFuente !== "lo que cuenta") x.video++; if (y?.a) x.agendo++; if (y?.c) { x.compro++; compradoras.push({ origen: rr.origen, entrada: rr.entrada.slice(0, 10), tema: rr.tema, fuente: rr.temaFuente, dice: (rr.dice || "").slice(0, 200), dolor: rr.dolor, objetivo: rr.objetivo, resumen: (rr.resumen || "").slice(0, 200) }); }
    });
    return NextResponse.json({ desde, total_recorridos: Object.keys(rec).length, por_origen: out, temas, compradoras });
  }
  if (q._rent) {
    // Cohortes de seguidoras nuevas (bienvenida) por semana: responden → llamada → venta (aproximado, sin cruce por correo).
    const { leer } = await import("../../../_panel/store");
    const [emb, ags, res, an, ig] = await Promise.all([
      leer<Record<string, { fecha: string; ids?: Record<string, string[]> } & Record<string, unknown>>>("embudo", {}),
      leer<{ id: string; contacto: string; estado: string }[]>("agendas", []),
      leer<Record<string, { asistio?: string; vendido?: string; importe?: number | null }>>("resultados", {}),
      leer<{ filas?: { fecha: string; gasto: number }[] }>("anuncios", {}),
      leer<{ seguidores_dia?: Record<string, number> }>("instagram", {}),
    ]);
    const r = new Map<string, { a: boolean; v: boolean; c: boolean; i: number }>();
    ags.filter((a) => a.estado !== "CANCELLED").forEach((a) => { const x = r.get(a.contacto) || { a: false, v: false, c: false, i: 0 }; const z = res[a.id] || {}; x.a = true; if (z.asistio === "si" || a.estado === "SHOWED") x.v = true; if (z.vendido === "si") { x.c = true; x.i += Number(z.importe) || 0; } r.set(a.contacto, x); });
    const g = new Map<string, number>(); (an.filas || []).forEach((f) => g.set(f.fecha, (g.get(f.fecha) || 0) + f.gasto));
    const sem: Record<string, Record<string, number>> = {};
    Object.values(emb).forEach((d) => {
      const x = new Date(`${d.fecha}T12:00:00Z`); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); const k = x.toISOString().slice(0, 10);
      const s2 = (sem[k] ||= { gasto: 0, seguidoras: 0, contactadas: 0, responden: 0, agendan: 0, vienen: 0, compran: 0, facturado: 0 });
      s2.gasto += g.get(d.fecha) || 0; s2.seguidoras += Number(ig.seguidores_dia?.[d.fecha]) || 0;
      s2.contactadas += Number(d.bienvenida_entran) || 0; s2.responden += Number(d.bienvenida_conversan) || 0;
      (d.ids?.bienvenida || []).forEach((c) => { const y = r.get(c); if (!y) return; if (y.a) s2.agendan++; if (y.v) s2.vienen++; if (y.c) { s2.compran++; s2.facturado += y.i; } });
    });
    return NextResponse.json(Object.fromEntries(Object.entries(sem).sort().map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([a, b]) => [a, Math.round(b)]))])));
  }
  if (q._oembed) {
    const tk = process.env.META_ACCESS_TOKEN || process.env.METAACCESSTOKEN || "";
    const u = new URL("https://graph.facebook.com/v26.0/instagram_oembed"); u.searchParams.set("url", q._oembed); u.searchParams.set("omitscript", "true"); u.searchParams.set("access_token", tk);
    const r = await fetch(u, { cache: "no-store" }); const j = await r.json();
    return NextResponse.json(j.error ? { error: j.error.message } : { author_name: j.author_name, author_url: j.author_url, title: j.title, thumbnail_url: j.thumbnail_url });
  }
  if (q._ig) {
    // Publicaciones públicas de una cuenta profesional de Instagram (business discovery), con enlace al vídeo.
    const { idInstagram } = await import("../../../_panel/meta");
    const tk = process.env.META_ACCESS_TOKEN || process.env.METAACCESSTOKEN || "";
    const ig = await idInstagram();
    const campos = `business_discovery.username(${q._ig}){username,name,biography,followers_count,media_count,media.limit(${Number(q.n) || 50})${q.after ? `.after(${q.after})` : ""}{id,caption,like_count,comments_count,media_type,media_product_type,permalink,timestamp,media_url,thumbnail_url}}`;
    const u = new URL(`https://graph.facebook.com/v26.0/${ig}`); u.searchParams.set("fields", campos); u.searchParams.set("access_token", tk);
    const r = await fetch(u, { cache: "no-store" }); const j = await r.json();
    return NextResponse.json(j.error ? { error: j.error.message } : j);
  }
  if (q._entorno) {
    // Solo nombres y longitud de las variables de conexión, nunca sus valores.
    const nombres = Object.keys(process.env).filter((k) => /meta|fb|facebook|insta|ig_|hotmart|stripe|whop|ads|token|cuenta|account|ghl/i.test(k) && !/^(VERCEL|NEXT|NODE|npm_|TURBO)/.test(k));
    return NextResponse.json({ entorno: process.env.VERCEL_ENV, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7), variables: nombres.sort().map((k) => ({ nombre: k, largo: (process.env[k] || "").length })) });
  }
  if (q._meta) {
    // Pruebas mínimas contra Meta: solo devuelve estados y mensajes de error, nunca el token.
    const tk = process.env.META_ACCESS_TOKEN || process.env.METAACCESSTOKEN || "";
    const cta = (process.env.META_AD_ACCOUNT_ID || process.env.METAADACCOUNTID || "").replace(/^act_/i, "").replace(/\D/g, "");
    const pruebas: Record<string, string> = {
      cuenta: `act_${cta}?fields=name,account_status,currency`,
      insights_simple: `act_${cta}/insights?fields=spend&date_preset=last_7d`,
      insights_ad: `act_${cta}/insights?level=ad&fields=ad_name,spend,actions&date_preset=last_7d&limit=5`,
      mis_cuentas: `me/adaccounts?fields=name,account_id&limit=10`,
    };
    const out: Record<string, unknown> = { cuenta_largo: cta.length };
    if (q._meta === "raw") {
      // Ruta libre relativa a la cuenta publicitaria, p. ej. p=insights?fields=spend
      const u = new URL(`https://graph.facebook.com/v26.0/act_${cta}/${q.p || ""}`);
      u.searchParams.set("access_token", tk);
      const r = await fetch(u, { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      return NextResponse.json(j.error ? { error: `${j.error.code}/${j.error.error_subcode || ""}: ${j.error.message}` } : { ok: true, filas: j.data?.length, muestra: JSON.stringify(j.data?.[0] || {}).slice(0, 400), acciones: Object.fromEntries(((j.data?.[0]?.actions || []) as { action_type: string; value: string }[]).map((x) => [x.action_type, x.value])) });
    }
    for (const v of [q._meta === "1" ? "v26.0" : q._meta]) {
      for (const [k, ruta] of Object.entries(pruebas)) {
        const r = await fetch(`https://graph.facebook.com/${v}/${ruta}&access_token=${encodeURIComponent(tk)}`.replace(/\?([^?]*)&access/, (m) => m).replace(/^([^?]*)&/, "$1?"), { cache: "no-store" });
        const j = await r.json().catch(() => ({}));
        out[`${v}:${k}`] = j.error ? `ERROR ${j.error.code}/${j.error.error_subcode || ""}: ${j.error.message}` : JSON.stringify(j).slice(0, 300);
      }
    }
    return NextResponse.json(out);
  }
  try {
    if (q._herramienta) {
      const nombre = q._herramienta; delete q._herramienta;
      const args: Record<string, unknown> = { limit: 1 };
      for (const [k, v] of Object.entries(q)) args[k] = /^\d+$/.test(v) ? Number(v) : v;
      const r = await ninjoHerramienta<Record<string, unknown>>(nombre, args);
      const { conversations, ...resto } = r as { conversations?: unknown[] };
      return NextResponse.json({ via: "mcp", ...resto, devueltas: Array.isArray(conversations) ? conversations.length : null });
    }
    const r = await ninjo<Record<string, unknown>>(ruta, { query: { limit: 1, ...q } });
    const { conversations, ...resto } = r as { conversations?: unknown[] };
    return NextResponse.json({ ...resto, devueltas: Array.isArray(conversations) ? conversations.length : null });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
