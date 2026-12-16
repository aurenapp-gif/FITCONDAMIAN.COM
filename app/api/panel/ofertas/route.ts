import { NextResponse } from "next/server";
import { quien, soloVigente } from "../../../_panel/equipo";
import { almacenListo, guardar, leer } from "../../../_panel/store";

// Tracker de upsell ("Ofertas clientas"): una fila por clienta y semana con 6 criterios Sí/No.
export const dynamic = "force-dynamic";

type Oferta = { id: string; clienta: string; fecha: string; c: string[]; notas?: string; autor?: string; actualizado: string };
const sn = (v: unknown) => (v === "si" || v === "no" ? v : "");

function limpiar(f: Partial<Oferta>, autor: string): Oferta | null {
  const id = String(f.id || "");
  if (!/^[A-Za-z0-9-]{6,40}$/.test(id)) return null;
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(String(f.fecha)) ? String(f.fecha) : new Date().toISOString().slice(0, 10);
  const c = Array.from({ length: 6 }, (_, i) => sn(Array.isArray(f.c) ? f.c[i] : ""));
  const notas = String(f.notas || "").trim().slice(0, 500);
  return { id, clienta: String(f.clienta || "").trim().slice(0, 80), fecha, c, notas: notas || undefined, autor, actualizado: new Date().toISOString() };
}

// Guarda una o varias filas: { fila } o { filas: [...] }.
export async function POST(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  if (!almacenListo()) return NextResponse.json({ error: "Falta conectar el almacenamiento." }, { status: 503 });
  let b: { fila?: Partial<Oferta>; filas?: Partial<Oferta>[] };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  const entrada = (b.filas || (b.fila ? [b.fila] : [])).slice(0, 200);
  const autor = await quien();
  const limpias = entrada.map((f) => limpiar(f, autor));
  if (!limpias.length || limpias.some((f) => !f)) return NextResponse.json({ error: "Fila no válida" }, { status: 400 });
  const todas = await leer<Record<string, Oferta>>("ofertas", {});
  limpias.forEach((f) => { todas[f!.id] = f!; });
  await guardar("ofertas", todas);
  return NextResponse.json({ ok: true, filas: limpias });
}

export async function DELETE(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  let b: { id?: string };
  try { b = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  const todas = await leer<Record<string, Oferta>>("ofertas", {});
  if (b.id && todas[b.id]) { delete todas[b.id]; await guardar("ofertas", todas); }
  return NextResponse.json({ ok: true });
}
