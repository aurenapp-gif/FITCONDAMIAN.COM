// Calendario de GoHighLevel (LeadConnector API v2) con un token de integración privada.
// Leer: View Calendars, View Calendar Events, View Contacts. Cancelar, reprogramar y marcar asistencia: Edit Calendar Events.
// Agendar desde el panel: además Edit Contacts (crea o actualiza la ficha de la persona).
// Variables: GHL_TOKEN (y opcional GHL_LOCATION_ID). Sustituye a las agendas que antes llegaban por Ninjo.
import { enParalelo } from "./ninjo";
import { guardar, leer, marcarSync } from "./store";

const BASE = "https://services.leadconnectorhq.com";
// Subcuenta de Fit con Damián (no es secreto: sale en la URL de GoHighLevel). Se puede cambiar con GHL_LOCATION_ID.
const LOCATION = () => process.env.GHL_LOCATION_ID || "qQYjI95ee3x7LqmVxF6v";
export const ghlListo = () => Boolean(process.env.GHL_TOKEN);

async function ghl<T>(ruta: string, query: Record<string, string> = {}, envio?: { metodo: "PUT" | "POST" | "DELETE"; cuerpo?: unknown }): Promise<T> {
  const url = new URL(ruta, BASE);
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url, {
    method: envio?.metodo || "GET",
    headers: { Authorization: `Bearer ${process.env.GHL_TOKEN}`, Version: "2021-04-15", Accept: "application/json", ...(envio?.cuerpo !== undefined ? { "Content-Type": "application/json" } : {}) },
    body: envio?.cuerpo !== undefined ? JSON.stringify(envio.cuerpo) : undefined,
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as T & { message?: string | string[] };
  if (!r.ok) {
    const pista = r.status === 401 || r.status === 403
      ? envio
        ? ruta.startsWith("/contacts") ? " (al token de GoHighLevel le falta el permiso Edit Contacts)" : " (al token de GoHighLevel le falta el permiso Edit Calendar Events)"
        : " (revisa que el token sea de esta subcuenta y tenga View Calendars, View Calendar Events y View Contacts)"
      : "";
    const msg = Array.isArray(j.message) ? j.message.join(" · ") : String(j.message || "");
    const e = new Error(`GoHighLevel ${r.status}: ${msg.slice(0, 160)}${pista}`) as Error & { status?: number };
    e.status = r.status;
    throw e;
  }
  return j;
}

// Horas en hora de Madrid con su desfase (2026-12-14T16:00:00.000+01:00), como las guardaba Ninjo.
function desfaseMadrid(ms: number): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000) / 60000);
}
export function horaMadrid(t?: string | number): string {
  if (t === undefined || t === "") return "";
  const ms = new Date(t).getTime();
  if (!Number.isFinite(ms)) return "";
  const off = desfaseMadrid(ms), a = Math.abs(off);
  const local = new Date(ms + off * 60000).toISOString().slice(0, 19);
  return `${local}.000${off >= 0 ? "+" : "-"}${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
}
// "2026-12-14T16:00" escrito en hora de Madrid → instante real.
export function deHoraMadrid(local: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const supuesto = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let ms = supuesto - desfaseMadrid(supuesto) * 60000;
  ms = supuesto - desfaseMadrid(ms) * 60000;
  return ms;
}

type Evento = { id: string; title?: string; calendarId?: string; contactId?: string; startTime?: string; dateAdded?: string; appointmentStatus?: string; deleted?: boolean };
type Contacto = { firstName?: string; lastName?: string; email?: string; phone?: string; tags?: string[] };
type Agenda = { id: string; contacto: string; fecha: string; reservada: string; estado: string; origen: string; nombre: string; instagram: string; telefono: string; setter: string; email: string; calendario?: string; ghl?: string };
const ESTADOS: Record<string, string> = { cancelled: "CANCELLED", showed: "SHOWED", noshow: "NO_SHOW", confirmed: "CONFIRMED", new: "BOOKED", invalid: "CANCELLED", active: "CONFIRMED", booked: "BOOKED" };
const iso = (t?: string) => horaMadrid(t);

export async function syncGHL(): Promise<Record<string, unknown>> {
  const loc = LOCATION();
  const { calendars = [] } = await ghl<{ calendars?: { id: string; name: string }[] }>("/calendars/", { locationId: loc });
  const desde = String(Date.now() - 400 * 864e5), hasta = String(Date.now() + 90 * 864e5);
  const eventos: (Evento & { cal: string })[] = [];
  await enParalelo(calendars, 3, async (c) => {
    const r = await ghl<{ events?: Evento[] }>("/calendars/events", { locationId: loc, calendarId: c.id, startTime: desde, endTime: hasta });
    // Los bloqueos de hora no tienen persona: van aparte (blob "bloqueos").
    (r.events || []).filter((e) => !e.deleted && e.contactId).forEach((e) => eventos.push({ ...e, cal: c.name }));
  });
  let bloqueos: number | string = 0;
  try { bloqueos = await syncBloqueos(calendars); } catch (e) { bloqueos = String(e).slice(0, 120); }
  // Datos de contacto (nombre, correo, teléfono), guardados para no repetir lecturas.
  const contactos = await leer<Record<string, Contacto>>("ghl_contactos", {});
  const faltan = Array.from(new Set(eventos.map((e) => e.contactId).filter((id): id is string => Boolean(id) && !contactos[id as string])));
  await enParalelo(faltan.slice(0, 300), 4, async (id) => {
    try { const r = await ghl<{ contact?: Contacto }>(`/contacts/${id}`); if (r.contact) contactos[id] = { firstName: r.contact.firstName, lastName: r.contact.lastName, email: r.contact.email, phone: r.contact.phone, tags: r.contact.tags }; } catch {}
  });
  await guardar("ghl_contactos", contactos);

  // Se mezclan con las agendas guardadas (las de Ninjo conservan su id, para no perder los resultados apuntados).
  const guardadas = await leer<Agenda[]>("agendas", []);
  let nuevas = 0, actualizadas = 0;
  for (const e of eventos) {
    const ct = contactos[e.contactId || ""] || {};
    const fecha = iso(e.startTime), email = String(ct.email || "").toLowerCase();
    const tel = String(ct.phone || "").replace(/\D/g, "").slice(-9);
    const igual = guardadas.find((a) => a.ghl === e.id || a.id === e.id) || guardadas.find((a) => !a.ghl && Math.abs(new Date(a.fecha).getTime() - new Date(fecha).getTime()) < 10 * 60000 &&
      ((email && a.email === email) || (tel && String(a.telefono || "").replace(/\D/g, "").slice(-9) === tel)));
    const datos = { fecha, estado: ESTADOS[String(e.appointmentStatus || "").toLowerCase()] || String(e.appointmentStatus || "BOOKED").toUpperCase(), ghl: e.id, calendario: e.cal };
    if (igual) { Object.assign(igual, datos, { reservada: e.dateAdded ? iso(e.dateAdded) : igual.reservada }); actualizadas++; }
    else {
      guardadas.push({ id: e.id, contacto: e.contactId || "", reservada: iso(e.dateAdded) || fecha, origen: "ghl", nombre: [ct.firstName, ct.lastName].filter(Boolean).join(" ") || String(e.title || "").split(" - ")[0],
        instagram: "", telefono: String(ct.phone || ""), setter: "", email, ...datos });
      nuevas++;
    }
  }
  guardadas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  await guardar("agendas", guardadas); await marcarSync("agendas"); await marcarSync("ghl");
  return { calendarios: calendars.length, eventos: eventos.length, nuevas, actualizadas, total: guardadas.length, bloqueos };
}

// ----- Cambios desde el panel -----
export type AccionCita = "cancelar" | "asistio" | "novino" | "pendiente" | "reprogramar";
const ESTADO_GHL: Record<Exclude<AccionCita, "reprogramar">, string> = { cancelar: "cancelled", asistio: "showed", novino: "noshow", pendiente: "confirmed" };
const idGHL = (a: Agenda) => a.ghl || (/^[A-Za-z0-9]{12,40}$/.test(a.id) ? a.id : "");

export async function cambiarCita(id: string, accion: AccionCita, nuevaHora?: string): Promise<{ estado: string; fecha: string }> {
  const agendas = await leer<Agenda[]>("agendas", []);
  const a = agendas.find((x) => x.id === id);
  if (!a) throw Object.assign(new Error("No encuentro esa llamada."), { status: 404 });
  const ev = idGHL(a);
  if (!ev) throw Object.assign(new Error("Esta llamada no está en GoHighLevel (es antigua, de Ninjo)."), { status: 400 });
  const ruta = `/calendars/events/appointments/${encodeURIComponent(ev)}`;
  let cuerpo: Record<string, unknown>;
  if (accion === "reprogramar") {
    const inicio = deHoraMadrid(nuevaHora || "");
    if (inicio === null) throw Object.assign(new Error("Fecha u hora no válida."), { status: 400 });
    if (inicio < Date.now() - 5 * 60000) throw Object.assign(new Error("La nueva hora ya ha pasado."), { status: 400 });
    // Se mantiene la duración de la cita.
    const act = await ghl<Record<string, unknown>>(ruta);
    const cita = ((act.appointment || act.event || act) as { startTime?: string; endTime?: string });
    const dur = cita.startTime && cita.endTime ? new Date(cita.endTime).getTime() - new Date(cita.startTime).getTime() : 0;
    const fin = inicio + (dur > 0 && dur < 6 * 3600000 ? dur : 30 * 60000);
    cuerpo = { startTime: horaMadrid(inicio), endTime: horaMadrid(fin) };
  } else {
    cuerpo = { appointmentStatus: ESTADO_GHL[accion] };
  }
  await ghl(ruta, {}, { metodo: "PUT", cuerpo });
  if (accion === "reprogramar") { a.fecha = horaMadrid(deHoraMadrid(nuevaHora || "") as number); if (a.estado === "CANCELLED" || a.estado === "NO_SHOW") a.estado = "CONFIRMED"; }
  else a.estado = ESTADOS[ESTADO_GHL[accion]];
  agendas.sort((x, y) => String(y.fecha).localeCompare(String(x.fecha)));
  await guardar("agendas", agendas);
  return { estado: a.estado, fecha: a.fecha };
}

// ----- Agendar desde el panel -----
type Calendario = { id: string; name: string; slotDuration?: number; slotDurationUnit?: string; isActive?: boolean; teamMembers?: { userId?: string; isPrimary?: boolean; priority?: number }[] };
export async function calendariosGHL(): Promise<{ id: string; nombre: string; minutos: number; usuario?: string }[]> {
  const { calendars = [] } = await ghl<{ calendars?: Calendario[] }>("/calendars/", { locationId: LOCATION() });
  return calendars.filter((c) => c.isActive !== false).map((c) => ({
    id: c.id, nombre: c.name,
    minutos: Math.round((Number(c.slotDuration) || 30) * (String(c.slotDurationUnit || "mins").startsWith("hour") ? 60 : 1)),
    // Quien atiende la llamada: el principal del calendario, o el primero del equipo.
    usuario: ((c.teamMembers || []).find((m) => m.isPrimary) || [...(c.teamMembers || [])].sort((a, b) => (b.priority || 0) - (a.priority || 0))[0])?.userId,
  }));
}

// Huecos libres de un día ("2026-12-14") en hora de Madrid ("16:00").
export async function huecosGHL(calendario: string, dia: string): Promise<string[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw Object.assign(new Error("Día no válido."), { status: 400 });
  const ini = deHoraMadrid(`${dia}T00:00`) as number;
  const r = await ghl<Record<string, { slots?: string[] } | string>>(`/calendars/${encodeURIComponent(calendario)}/free-slots`,
    { startDate: String(ini), endDate: String(ini + 864e5 - 1), timezone: "Europe/Madrid" });
  const horas = new Set<string>();
  Object.values(r).forEach((v) => { if (v && typeof v === "object" && Array.isArray(v.slots)) v.slots.forEach((t) => { const h = horaMadrid(t); if (h.slice(0, 10) === dia) horas.add(h.slice(11, 16)); }); });
  return Array.from(horas).sort();
}

export type NuevaCita = { calendario: string; inicio: string; nombre: string; email?: string; telefono?: string; instagram?: string; fueraDeHueco?: boolean };
export async function agendarGHL(n: NuevaCita): Promise<Agenda> {
  const nombre = String(n.nombre || "").trim().slice(0, 80);
  const email = String(n.email || "").trim().toLowerCase().slice(0, 120);
  let telefono = String(n.telefono || "").replace(/[^\d+]/g, "").slice(0, 20);
  if (/^[6789]\d{8}$/.test(telefono)) telefono = `+34${telefono}`;
  const instagram = String(n.instagram || "").trim().replace(/^@/, "").replace(/[^\w.]/g, "").slice(0, 40);
  if (!nombre) throw Object.assign(new Error("Falta el nombre."), { status: 400 });
  if (!email && !telefono) throw Object.assign(new Error("Pon al menos el correo o el teléfono."), { status: 400 });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Object.assign(new Error("El correo no es válido."), { status: 400 });
  const inicio = deHoraMadrid(n.inicio);
  if (inicio === null) throw Object.assign(new Error("Fecha u hora no válida."), { status: 400 });
  if (inicio < Date.now() - 5 * 60000) throw Object.assign(new Error("Esa hora ya ha pasado."), { status: 400 });
  const cal = (await calendariosGHL()).find((c) => c.id === n.calendario);
  if (!cal) throw Object.assign(new Error("Elige un calendario."), { status: 400 });

  // Ficha de la persona en GoHighLevel (si ya existe por correo o teléfono, se actualiza).
  const [firstName, ...resto] = nombre.split(/\s+/);
  const ct = await ghl<{ contact?: { id: string } }>("/contacts/upsert", {}, { metodo: "POST", cuerpo: {
    locationId: LOCATION(), firstName, lastName: resto.join(" ") || undefined, email: email || undefined, phone: telefono || undefined, source: "Panel FCD",
  } });
  const contactId = ct.contact?.id;
  if (!contactId) throw new Error("GoHighLevel no ha devuelto la ficha de la persona.");

  const fin = inicio + cal.minutos * 60000;
  const cita = await ghl<{ id?: string; appointment?: { id?: string }; event?: { id?: string } }>("/calendars/events/appointments", {}, { metodo: "POST", cuerpo: {
    calendarId: cal.id, locationId: LOCATION(), contactId, ...(cal.usuario ? { assignedUserId: cal.usuario } : {}), startTime: horaMadrid(inicio), endTime: horaMadrid(fin),
    title: instagram ? `${nombre} (@${instagram})` : nombre, appointmentStatus: "confirmed", ignoreFreeSlotValidation: Boolean(n.fueraDeHueco),
  } });
  const ev = cita.id || cita.appointment?.id || cita.event?.id;
  if (!ev) throw new Error("GoHighLevel no ha devuelto la cita.");

  const contactos = await leer<Record<string, Contacto>>("ghl_contactos", {});
  contactos[contactId] = { ...contactos[contactId], firstName, lastName: resto.join(" "), email, phone: telefono };
  await guardar("ghl_contactos", contactos);
  const agenda: Agenda = { id: ev, contacto: contactId, fecha: horaMadrid(inicio), reservada: horaMadrid(Date.now()), estado: "CONFIRMED", origen: "panel",
    nombre, instagram, telefono, setter: "sí", email, calendario: cal.nombre, ghl: ev };
  const agendas = await leer<Agenda[]>("agendas", []);
  agendas.push(agenda);
  agendas.sort((x, y) => String(y.fecha).localeCompare(String(x.fecha)));
  await guardar("agendas", agendas);
  return agenda;
}

// Comprueba los permisos de escritura sin cambiar nada: peticiones inválidas a propósito.
// 401/403 = falta el permiso; cualquier otro error (400/404/422) = el permiso está.
export async function permisosGHL(): Promise<Record<string, string>> {
  const probar = async (ruta: string, metodo: "PUT" | "POST", cuerpo: unknown) => {
    const r = await fetch(new URL(ruta, BASE), { method: metodo, cache: "no-store", body: JSON.stringify(cuerpo),
      headers: { Authorization: `Bearer ${process.env.GHL_TOKEN}`, Version: "2021-04-15", Accept: "application/json", "Content-Type": "application/json" } });
    const j = (await r.json().catch(() => ({}))) as { message?: string | string[] };
    const msg = (Array.isArray(j.message) ? j.message.join(" · ") : String(j.message || "")).slice(0, 120);
    return `${r.status === 401 || r.status === 403 ? "FALTA" : "OK"} (${r.status}${msg ? `: ${msg}` : ""})`;
  };
  return {
    editarCitas: await probar("/calendars/events/appointments/permiso-prueba-inexistente", "PUT", { appointmentStatus: "confirmed" }),
    editarContactos: await probar("/contacts/upsert", "POST", { locationId: LOCATION(), email: "no-es-un-correo" }),
  };
}

// ----- Horas bloqueadas -----
// Un bloqueo de GoHighLevel ocupa la hora en el calendario (nadie puede reservarla) sin crear ninguna persona.
export type Bloqueo = { id: string; inicio: string; fin: string; titulo: string; calendario: string; origen: "panel" | "ghl"; creado?: string };
type EventoBloqueo = { id: string; title?: string; startTime?: string; endTime?: string; calendarId?: string; deleted?: boolean };

async function syncBloqueos(calendars: { id: string; name: string }[]): Promise<number> {
  const desde = String(Date.now() - 30 * 864e5), hasta = String(Date.now() + 120 * 864e5);
  const vistos = new Map<string, Bloqueo>();
  for (const c of calendars) {
    const r = await ghl<{ events?: EventoBloqueo[] }>("/calendars/blocked-slots", { locationId: LOCATION(), calendarId: c.id, startTime: desde, endTime: hasta });
    (r.events || []).filter((e) => !e.deleted && e.startTime).forEach((e) => vistos.set(e.id, {
      id: e.id, inicio: horaMadrid(e.startTime), fin: horaMadrid(e.endTime || e.startTime), titulo: String(e.title || "").trim(), calendario: c.name, origen: "ghl" }));
  }
  const previos = await leer<Bloqueo[]>("bloqueos", []);
  // Se conserva quién lo creó (panel) y se quitan los que ya no están en GoHighLevel.
  const lista = Array.from(vistos.values()).map((b) => { const p = previos.find((x) => x.id === b.id); return p ? { ...b, origen: p.origen, creado: p.creado } : b; });
  lista.sort((a, b) => a.inicio.localeCompare(b.inicio));
  await guardar("bloqueos", lista);
  return lista.length;
}

export async function bloquearGHL(n: { calendario: string; inicio: string; fin?: string; titulo: string }): Promise<Bloqueo> {
  const titulo = String(n.titulo || "").trim().slice(0, 80) || "Hora bloqueada";
  const inicio = deHoraMadrid(n.inicio);
  if (inicio === null) throw Object.assign(new Error("Fecha u hora no válida."), { status: 400 });
  if (inicio < Date.now() - 5 * 60000) throw Object.assign(new Error("Esa hora ya ha pasado."), { status: 400 });
  const cal = (await calendariosGHL()).find((c) => c.id === n.calendario);
  if (!cal) throw Object.assign(new Error("Elige un calendario."), { status: 400 });
  const fin = n.fin ? deHoraMadrid(n.fin) : inicio + cal.minutos * 60000;
  if (fin === null || fin <= inicio || fin - inicio > 12 * 3600000) throw Object.assign(new Error("La hora de fin no es válida."), { status: 400 });
  const r = await ghl<{ id?: string; event?: { id?: string } }>("/calendars/events/block-slots", {}, { metodo: "POST", cuerpo: {
    locationId: LOCATION(), calendarId: cal.id, startTime: horaMadrid(inicio), endTime: horaMadrid(fin), title: titulo,
  } });
  const id = r.id || r.event?.id;
  if (!id) throw new Error("GoHighLevel no ha devuelto el bloqueo.");
  const b: Bloqueo = { id, inicio: horaMadrid(inicio), fin: horaMadrid(fin), titulo, calendario: cal.nombre, origen: "panel", creado: horaMadrid(Date.now()) };
  const lista = (await leer<Bloqueo[]>("bloqueos", [])).filter((x) => x.id !== id);
  lista.push(b); lista.sort((a, c) => a.inicio.localeCompare(c.inicio));
  await guardar("bloqueos", lista);
  return b;
}

export async function quitarBloqueoGHL(id: string): Promise<void> {
  if (!/^[A-Za-z0-9]{8,64}$/.test(id)) throw Object.assign(new Error("Bloqueo no válido."), { status: 400 });
  await ghl(`/calendars/events/${encodeURIComponent(id)}`, {}, { metodo: "DELETE" });
  await guardar("bloqueos", (await leer<Bloqueo[]>("bloqueos", [])).filter((x) => x.id !== id));
}
