import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { guardar, leer } from "../../../_panel/store";
import { hashClave, type AccesoConsultoria } from "../../../_panel/consultoria";

// Desde el panel principal (con tu sesión): crear o cambiar la contraseña de la consultoría, o desactivar su acceso.
export const dynamic = "force-dynamic";

export async function GET() {
  const acc = await leer<AccesoConsultoria>("consultoria", null);
  return NextResponse.json({ activo: Boolean(acc), creado: acc?.creado || null });
}

export async function POST(req: Request) {
  let c: { accion?: string };
  try { c = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  if (c.accion === "desactivar") { await guardar("consultoria", null); return NextResponse.json({ ok: true, activo: false }); }
  // Contraseña nueva legible: 3 grupos de 4 caracteres sin letras confusas.
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const b = randomBytes(12);
  const clave = Array.from(b, (x) => abc[x % abc.length]).join("").replace(/(.{4})(?=.)/g, "$1-");
  const h = hashClave(clave);
  await guardar("consultoria", { ...h, creado: new Date().toISOString() });
  return NextResponse.json({ ok: true, activo: true, clave });
}
