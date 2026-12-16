import { NextResponse } from "next/server";
import { guardarClientas } from "../../../_panel/clientas";
import { quien, soloVigente } from "../../../_panel/equipo";
import { almacenListo } from "../../../_panel/store";

// Guarda la lista de clientas activas (una por línea o como lista).
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  if (!almacenListo()) return NextResponse.json({ error: "Falta conectar el almacenamiento." }, { status: 503 });
  let b: { nombres?: unknown };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  return NextResponse.json({ ok: true, clientas: await guardarClientas(b.nombres, await quien()) });
}
