import { NextResponse } from "next/server";
import { leerImagen } from "../../../_panel/store";
import { soloVigente } from "../../../_panel/equipo";

// Miniatura guardada de una historia (la ruta está protegida por la sesión del panel en el middleware).
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^\d{5,30}$/.test(id)) return NextResponse.json({ error: "id no válido" }, { status: 400 });
  const img = await leerImagen(`historia-${id}.jpg`);
  if (!img) return new NextResponse(null, { status: 404 });
  return new NextResponse(img.datos, { headers: { "Content-Type": img.tipo, "Cache-Control": "private, max-age=86400" } });
}
