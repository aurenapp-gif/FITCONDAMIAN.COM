// Calendario de GoHighLevel (LeadConnector API v2) con un token de integración privada de solo lectura.
// Variables: GHL_TOKEN y GHL_LOCATION_ID. Sustituye a las agendas que antes llegaban por Ninjo.
import { enParalelo } from "./ninjo";
import { guardar, leer, marcarSync } from "./store";

const BASE = "https://services.leadconnectorhq.com";
// Subcuenta de Fit con Damián (no es secreto: sale en la URL de GoHighLevel). Se puede cambiar con GHL_LOCATION_ID.
const LOCATION = () => process.env.GHL_LOCATION_ID || "qQYjI95ee3x7LqmVxF6v";
export const ghlListo = () => Boolean(process.env.GHL_TOKEN);

async function ghl<T>(ruta: string, query: Record<string, string> = {}): Promise<T> {
  const url = new URL(ruta, BASE);
  Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
  const r = await fetch(url, { headers: { Authorization: `Bearer ${process.env.GHL_TOKEN}`, Version: "2021-04-15", Accept: "application/json" }, cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as T & { message?: string | string[] };
  if (!r.ok) {
    const pista = r.status === 401 || r.status === 403
      ? " (revisa que el token sea de esta subcuenta y tenga View Calendars, View Calendar Events y View Contacts)"
      : "";
    throw new Error(`GoHighLevel ${r.status} en ${ruta}: ${String(j.message || "").slice(0, 160)}${pista}`);
  }
  return j;
}

type Evento = { id: string; title?: string; calendarId?: string; contactId?: string; startTime?: string; dateAdded?: string; appointmentStatus?: string; deleted?: boolean };
type Contacto = { firstName?: string; lastName?: string; email?: string; phone?: string; tags?: string[] };
type Agenda = { id: string; contacto: string; fecha: string; reservada: string; estado: string; origen: string; nombre: string; instagram: string; telefono: string; setter: string; email: string; calendario?: string; ghl?: string };
const ESTADOS: Record<string, string> = { cancelled: "CANCELLED", showed: "SHOWED", noshow: "NO_SHOW", confirmed: "CONFIRMED", new: "BOOKED", invalid: "CANCELLED" };
const iso = (t?: string) => (t ? new Date(t).toISOString() : "");

export async function syncGHL(): Promise<Record<string, unknown>> {
  const loc = LOCATION();
  const { calendars = [] } = await ghl<{ calendars?: { id: string; name: string }[] }>("/calendars/", { locationId: loc });
  const desde = String(Date.now() - 400 * 864e5), hasta = String(Date.now() + 90 * 864e5);
  const eventos: (Evento & { cal: string })[] = [];
  await enParalelo(calendars, 3, async (c) => {
    const r = await ghl<{ events?: Evento[] }>("/calendars/events", { locationId: loc, calendarId: c.id, startTime: desde, endTime: hasta });
    (r.events || []).filter((e) => !e.deleted).forEach((e) => eventos.push({ ...e, cal: c.name }));
  });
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
    if (igual) { Object.assign(igual, datos, { reservada: igual.reservada || iso(e.dateAdded) }); actualizadas++; }
    else {
      guardadas.push({ id: e.id, contacto: e.contactId || "", reservada: iso(e.dateAdded) || fecha, origen: "ghl", nombre: [ct.firstName, ct.lastName].filter(Boolean).join(" ") || String(e.title || "").split(" - ")[0],
        instagram: "", telefono: String(ct.phone || ""), setter: "", email, ...datos });
      nuevas++;
    }
  }
  guardadas.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  await guardar("agendas", guardadas); await marcarSync("agendas"); await marcarSync("ghl");
  return { calendarios: calendars.length, eventos: eventos.length, nuevas, actualizadas, total: guardadas.length };
}
