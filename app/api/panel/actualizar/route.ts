import { NextResponse } from "next/server";
import { ejecutar } from "../../../_panel/sincronizar";
import { almacenListo } from "../../../_panel/store";
import { soloVigente } from "../../../_panel/equipo";

// Botón "Actualizar ahora" del panel (protegido por la sesión). ?completo=1 recalcula también el embudo.
// También acepta la clave de sincronización (Bearer) para lanzarlo desde fuera.

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  if (!almacenListo()) return NextResponse.json({ error: "Falta el almacén de datos en Vercel." }, { status: 503 });
  const informe = await ejecutar("boton", new URL(req.url).searchParams.get("completo") === "1");
  return NextResponse.json(informe, { status: informe.ok ? 200 : 500 });
}
