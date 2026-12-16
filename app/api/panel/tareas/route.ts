import { NextResponse } from "next/server";
import { guardar, leer, marcarSync } from "../../../_panel/store";
import { soloVigente } from "../../../_panel/equipo";

// Tareas marcadas como hechas en el panel (solo con sesión). POST { id, hecha }
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const sinAcceso = await soloVigente(); if (sinAcceso) return sinAcceso;
  let c: { id?: unknown; hecha?: unknown };
  try { c = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  const id = String(c.id || "").slice(0, 160);
  if (!id) return NextResponse.json({ error: "Falta la tarea" }, { status: 400 });
  const hechas = await leer<Record<string, string>>("tareas_hechas", {});
  if (c.hecha === false) delete hechas[id]; else hechas[id] = new Date().toISOString();
  // Se guardan como mucho 2.000 (las más recientes).
  const lista = Object.entries(hechas).sort((a, b) => (a[1] < b[1] ? 1 : -1)).slice(0, 2000);
  await guardar("tareas_hechas", Object.fromEntries(lista)); await marcarSync("tareas_hechas");
  return NextResponse.json({ ok: true });
}
