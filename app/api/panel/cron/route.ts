import { NextResponse } from "next/server";
import { cronCorrecto } from "../../../_panel/auth";
import { ninjoListo } from "../../../_panel/ninjo";
import { ejecutar } from "../../../_panel/sincronizar";
import { almacenListo } from "../../../_panel/store";

// Tarea programada de Vercel (vercel.json → crons). Vercel la llama con "Authorization: Bearer <CRON_SECRET>".
// ?solo=rapida actualiza agendas, seguidores, publicaciones y orígenes; sin parámetro, también el embudo.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(req: Request) {
  if (!cronCorrecto(req)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  if (!almacenListo() || !ninjoListo()) return NextResponse.json({ error: "Falta configurar el almacén o el acceso a Ninjo" }, { status: 503 });
  const q = new URL(req.url).searchParams;
  const informe = await ejecutar("cron", q.get("solo") !== "rapida", Number(q.get("dias")) || 21);
  return NextResponse.json(informe, { status: informe.ok ? 200 : 500 });
}
