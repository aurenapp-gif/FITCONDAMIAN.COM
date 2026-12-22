import { NextResponse } from "next/server";
import { agendarGHL, bloquearGHL, quitarBloqueoGHL, calendariosGHL, cambiarCita, ghlListo, huecosGHL, type AccionCita, type NuevaCita } from "../../../_panel/ghl";
import { soloVigente } from "../../../_panel/equipo";

// Llamadas en GoHighLevel desde el panel: agendar, cancelar, reprogramar o marcar si vino.
// Protegida por la sesión del panel (middleware).

export const dynamic = "force-dynamic";
// Asistencia (asistio/novino/pendiente) ya no se escribe en GoHighLevel: cambiar el estado de la cita relanza sus avisos.
const ACCIONES: AccionCita[] = ["cancelar", "reprogramar"];

function fallo(e: unknown) {
  const status = (e as { status?: number }).status;
  return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: status && status >= 400 && status < 500 ? status : 502 });
}

// Calendarios y, si se pide un día, sus huecos libres.
export async function GET(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  if (!ghlListo()) return NextResponse.json({ error: "GoHighLevel no está conectado (falta GHL_TOKEN)." }, { status: 503 });
  const q = new URL(req.url).searchParams;
  try {
    const calendarios = await calendariosGHL();
    const cal = q.get("calendario"), dia = q.get("dia");
    const huecos = cal && dia ? await huecosGHL(cal, dia) : [];
    return NextResponse.json({ calendarios, huecos });
  } catch (e) { return fallo(e); }
}

export async function POST(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  if (!ghlListo()) return NextResponse.json({ error: "GoHighLevel no está conectado (falta GHL_TOKEN)." }, { status: 503 });
  let b: { id?: string; accion?: string; fecha?: string; fin?: string; titulo?: string } & Partial<NuevaCita>;
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  try {
    if (b.accion === "agendar") {
      const agenda = await agendarGHL({ calendario: String(b.calendario || ""), inicio: String(b.inicio || ""), nombre: String(b.nombre || ""),
        email: b.email, telefono: b.telefono, instagram: b.instagram, fueraDeHueco: Boolean(b.fueraDeHueco) });
      return NextResponse.json({ ok: true, agenda });
    }
    if (b.accion === "bloquear") {
      const bloqueo = await bloquearGHL({ calendario: String(b.calendario || ""), inicio: String(b.inicio || ""), fin: b.fin ? String(b.fin) : undefined, titulo: String(b.titulo || "") });
      return NextResponse.json({ ok: true, bloqueo });
    }
    if (b.accion === "desbloquear") {
      await quitarBloqueoGHL(String(b.id || ""));
      return NextResponse.json({ ok: true });
    }
    if (!b.id || !/^[A-Za-z0-9-]{8,64}$/.test(b.id)) return NextResponse.json({ error: "Llamada no válida" }, { status: 400 });
    if (!ACCIONES.includes(b.accion as AccionCita)) return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
    const agenda = await cambiarCita(b.id, b.accion as AccionCita, b.fecha);
    return NextResponse.json({ ok: true, agenda });
  } catch (e) { return fallo(e); }
}
