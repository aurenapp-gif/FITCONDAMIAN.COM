import { NextResponse } from "next/server";
import { cambiarCita, ghlListo, type AccionCita } from "../../../_panel/ghl";

// Cambia una llamada en GoHighLevel desde el panel: cancelar, reprogramar o marcar si vino.
// Protegida por la sesión del panel (middleware).

export const dynamic = "force-dynamic";
const ACCIONES: AccionCita[] = ["cancelar", "asistio", "novino", "pendiente", "reprogramar"];

export async function POST(req: Request) {
  if (!ghlListo()) return NextResponse.json({ error: "GoHighLevel no está conectado (falta GHL_TOKEN)." }, { status: 503 });
  let b: { id?: string; accion?: string; fecha?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  if (!b.id || !/^[A-Za-z0-9-]{8,64}$/.test(b.id)) return NextResponse.json({ error: "Llamada no válida" }, { status: 400 });
  if (!ACCIONES.includes(b.accion as AccionCita)) return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  try {
    const agenda = await cambiarCita(b.id, b.accion as AccionCita, b.fecha);
    return NextResponse.json({ ok: true, agenda });
  } catch (e) {
    const status = (e as { status?: number }).status;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Error" }, { status: status && status >= 400 && status < 500 ? status : 502 });
  }
}
