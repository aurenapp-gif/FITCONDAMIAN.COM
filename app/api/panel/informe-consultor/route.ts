import { NextResponse } from "next/server";
import { guardar, leer, marcarSync } from "../../../_panel/store";
import { sesionActual } from "../../../_panel/equipo";

// Informe mensual para el consultor: valores corregidos a mano y foto de los datos automáticos, por mes. Solo la cuenta principal.
// POST { mes: "AAAA-MM", k?, valor? (número; null borra la corrección), foto? { fila: número } }
export const dynamic = "force-dynamic";

type Mes = { v?: Record<string, number>; foto?: Record<string, number>; actualizado?: string };

export async function POST(req: Request) {
  const s = await sesionActual();
  if (!s || s.rol !== "duena") return NextResponse.json({ error: "Solo la cuenta principal puede editar el informe" }, { status: 403 });
  let c: { mes?: unknown; k?: unknown; valor?: unknown; foto?: unknown };
  try { c = await req.json(); } catch { return NextResponse.json({ error: "JSON no válido" }, { status: 400 }); }
  const mes = String(c.mes || "");
  if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(mes)) return NextResponse.json({ error: "Mes no válido" }, { status: 400 });
  const todo = await leer<Record<string, Mes>>("informe_consultor", {});
  const m: Mes = { ...(todo[mes] || {}) };
  if (c.k !== undefined) {
    const k = String(c.k);
    if (!/^[a-zA-Z]{2,20}$/.test(k)) return NextResponse.json({ error: "Fila no válida" }, { status: 400 });
    m.v = { ...(m.v || {}) };
    if (c.valor === null || c.valor === "" || c.valor === undefined) delete m.v[k];
    else {
      const n = Number(c.valor);
      if (!Number.isFinite(n) || Math.abs(n) > 1e8) return NextResponse.json({ error: "Número no válido" }, { status: 400 });
      m.v[k] = Math.round(n * 100) / 100;
    }
  }
  if (c.foto && typeof c.foto === "object") {
    const foto: Record<string, number> = {};
    Object.entries(c.foto as Record<string, unknown>).slice(0, 40).forEach(([k, v]) => { if (/^[a-zA-Z]{2,20}$/.test(k) && typeof v === "number" && Number.isFinite(v)) foto[k] = Math.round(v * 100) / 100; });
    m.foto = foto;
  }
  m.actualizado = new Date().toISOString();
  todo[mes] = m;
  await guardar("informe_consultor", todo);
  await marcarSync("informe_consultor");
  return NextResponse.json({ ok: true, mes: m });
}
