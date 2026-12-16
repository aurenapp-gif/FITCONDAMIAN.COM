import { NextResponse } from "next/server";
import { cifrarClave, claveNueva, emailValido, guardarEquipo, leerEquipo, limpiarAreas, normalizarEmail, publico, sesionActual } from "../../../_panel/equipo";

// Personas del equipo y sus áreas. Solo la cuenta principal (el middleware ya bloquea al equipo).
export const dynamic = "force-dynamic";

async function soloAdmin() {
  const s = await sesionActual();
  return s?.rol === "duena" ? null : NextResponse.json({ error: "Solo la cuenta principal puede gestionar el equipo." }, { status: 403 });
}

export async function GET() {
  const no = await soloAdmin(); if (no) return no;
  return NextResponse.json({ equipo: (await leerEquipo()).map(publico) });
}

// Crear o cambiar una persona. Devuelve la contraseña solo cuando se crea o se pide una nueva.
export async function POST(req: Request) {
  const no = await soloAdmin(); if (no) return no;
  let b: { email?: string; nombre?: string; areas?: string[]; activo?: boolean; nuevaClave?: boolean };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  const email = normalizarEmail(b.email);
  if (!emailValido(email)) return NextResponse.json({ error: "Correo no válido." }, { status: 400 });
  const equipo = await leerEquipo();
  let m = equipo.find((x) => x.email === email);
  let clave: string | undefined;
  if (!m) {
    clave = claveNueva();
    m = { email, nombre: "", areas: [], activo: true, v: 1, clave: await cifrarClave(clave), creado: new Date().toISOString() };
    equipo.push(m);
  } else if (b.nuevaClave) {
    clave = claveNueva();
    m.clave = await cifrarClave(clave);
  }
  if (typeof b.nombre === "string") m.nombre = b.nombre.trim().slice(0, 60);
  if (b.areas !== undefined) m.areas = limpiarAreas(b.areas);
  if (typeof b.activo === "boolean") m.activo = b.activo;
  m.v = (m.v || 0) + 1; // cualquier cambio cierra sus sesiones abiertas
  await guardarEquipo(equipo);
  return NextResponse.json({ ok: true, miembro: publico(m), clave });
}

export async function DELETE(req: Request) {
  const no = await soloAdmin(); if (no) return no;
  let b: { email?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  const email = normalizarEmail(b.email);
  await guardarEquipo((await leerEquipo()).filter((x) => x.email !== email));
  return NextResponse.json({ ok: true });
}
